"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.PayoutsService = void 0;
const common_1 = require("@nestjs/common");
const audit_service_1 = require("../common/audit.service");
const db_service_1 = require("../common/db.service");
const events_gateway_1 = require("../common/events.gateway");
const notifications_service_1 = require("../common/notifications.service");
const settings_service_1 = require("../common/settings.service");
const ledger_service_1 = require("./ledger.service");
const gs = (n) => `₲ ${new Intl.NumberFormat('es-PY').format(Math.round(n))}`;
let PayoutsService = class PayoutsService {
    constructor(db, ledger, settings, audit, events, notifications) {
        this.db = db;
        this.ledger = ledger;
        this.settings = settings;
        this.audit = audit;
        this.events = events;
        this.notifications = notifications;
    }
    async driverOf(userId, db = this.db.pool, lock = false) {
        const d = await this.db.one(`SELECT id, user_id, status FROM drivers WHERE user_id = $1 ${lock ? 'FOR UPDATE' : ''}`, [userId], db);
        if (!d)
            throw new common_1.ForbiddenException('Solo conductores');
        return d;
    }
    async balances(userId, db = this.db.pool) {
        const available = await this.ledger.liabilityBalance(await this.ledger.account(db, 'driver_payable', userId), db);
        const reserved = await this.ledger.liabilityBalance(await this.ledger.account(db, 'driver_reserved', userId), db);
        const hist = await this.db.one(`SELECT COALESCE(sum(e.amount),0)::float AS total FROM ledger_entries e JOIN ledger_transactions t ON t.id = e.transaction_id
       JOIN ledger_accounts a ON a.id = e.account_id
       WHERE a.owner_user_id = $1 AND a.account_type = 'driver_payable' AND e.direction = 'credit' AND t.reference_type = 'trip'`, [userId], db);
        return { available, reserved, historic: hist.total };
    }
    async wallet(userId) {
        await this.driverOf(userId);
        const [b, min, sla, rate, accounts, payouts] = await Promise.all([
            this.balances(userId), this.settings.num('payout_min', 50000), this.settings.get('payout_sla_text', ''),
            this.settings.num('commission_percent', 12.5), this.bankAccounts(userId), this.payoutsOf(userId),
        ]);
        return { currency: 'PYG', ...b, payoutMin: min, payoutSla: sla, commissionPercent: rate, driverPercent: 100 - rate, bankAccounts: accounts, payouts };
    }
    async transactions(userId) {
        const accs = await this.db.many(`SELECT id, account_type FROM ledger_accounts WHERE owner_user_id = $1 AND account_type IN ('driver_payable','driver_reserved')`, [userId]);
        if (!accs.length)
            return [];
        return this.db.many(`SELECT e.id, a.account_type AS bucket, e.direction, e.amount::float, t.reference_type, t.reference_id, t.description, e.created_at
       FROM ledger_entries e JOIN ledger_transactions t ON t.id = e.transaction_id JOIN ledger_accounts a ON a.id = e.account_id
       WHERE e.account_id = ANY($1::uuid[]) ORDER BY e.id DESC LIMIT 200`, [accs.map((a) => a.id)]);
    }
    async bankAccounts(userId) {
        const rows = await this.db.many(`SELECT b.id, b.bank_name, b.holder_name, b.holder_document, b.account_type, b.account_number, b.alias, b.is_default, b.created_at
       FROM driver_bank_accounts b JOIN drivers d ON d.id = b.driver_id WHERE d.user_id = $1 AND b.disabled_at IS NULL ORDER BY b.created_at`, [userId]);
        return rows.map(({ account_number, holder_document, ...r }) => ({ ...r, account_last4: String(account_number).slice(-4), holder_document_masked: `•••${String(holder_document).slice(-3)}` }));
    }
    async addBankAccount(userId, input, req) {
        const driver = await this.driverOf(userId);
        const count = await this.db.one('SELECT count(*)::int AS n FROM driver_bank_accounts WHERE driver_id = $1 AND disabled_at IS NULL', [driver.id]);
        if (count.n >= 3)
            throw new common_1.ConflictException('Máximo 3 cuentas activas');
        const acc = await this.db.tx(async (db) => {
            const makeDefault = input.makeDefault || count.n === 0;
            if (makeDefault)
                await db.query('UPDATE driver_bank_accounts SET is_default = false WHERE driver_id = $1', [driver.id]);
            const row = await this.db.one(`INSERT INTO driver_bank_accounts(driver_id, bank_name, holder_name, holder_document, account_type, account_number, alias, is_default)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`, [driver.id, input.bankName.trim(), input.holderName.trim(), input.holderDocument.trim(), input.accountType, input.accountNumber.replace(/\s+/g, ''), input.alias?.trim() || null, makeDefault], db);
            await this.audit.log({ actor: userId, action: 'bank_account.add', entityType: 'driver_bank_account', entityId: row.id,
                after: { bank: input.bankName, last4: input.accountNumber.slice(-4), type: input.accountType }, ip: req?.ip }, db);
            return row;
        });
        await this.notifications.notify(userId, { title: 'Cuenta bancaria agregada', body: `Se registró una cuenta en ${input.bankName} terminada en ${input.accountNumber.slice(-4)}. Si no fuiste vos, contactá a soporte.`, url: '/conductor/', tag: 'bank-account' });
        return { id: acc.id, accounts: await this.bankAccounts(userId) };
    }
    async disableBankAccount(userId, accountId, req) {
        const driver = await this.driverOf(userId);
        const pending = await this.db.one(`SELECT 1 FROM payout_requests WHERE bank_account_id = $1 AND status IN ('pending','processing')`, [accountId]);
        if (pending)
            throw new common_1.ConflictException('La cuenta tiene un retiro en curso');
        const r = await this.db.one(`UPDATE driver_bank_accounts SET disabled_at = now(), is_default = false WHERE id = $1 AND driver_id = $2 AND disabled_at IS NULL RETURNING id`, [accountId, driver.id]);
        if (!r)
            throw new common_1.NotFoundException('Cuenta no encontrada');
        await this.audit.log({ actor: userId, action: 'bank_account.disable', entityType: 'driver_bank_account', entityId: accountId, ip: req?.ip });
        await this.notifications.notify(userId, { title: 'Cuenta bancaria eliminada', body: 'Se eliminó una cuenta para retiros. Si no fuiste vos, contactá a soporte.', url: '/conductor/', tag: 'bank-account' });
        return { accounts: await this.bankAccounts(userId) };
    }
    payoutsOf(userId) {
        return this.db.many(`SELECT pr.id, pr.amount::float, pr.status, pr.created_at, pr.approved_at, pr.completed_at, pr.transferred_at, pr.transfer_reference, pr.reason,
              pr.bank_snapshot->>'bank_name' AS bank_name, right(pr.bank_snapshot->>'account_number', 4) AS account_last4
       FROM payout_requests pr JOIN drivers d ON d.id = pr.driver_id WHERE d.user_id = $1 ORDER BY pr.created_at DESC LIMIT 50`, [userId]);
    }
    async request(userId, amount, bankAccountId, idempotencyKey, req) {
        const min = await this.settings.num('payout_min', 50000);
        if (!Number.isInteger(amount) || amount < min)
            throw new common_1.BadRequestException(`El retiro mínimo es ${gs(min)}`);
        const out = await this.db.tx(async (db) => {
            const driver = await this.driverOf(userId, db, true);
            if (idempotencyKey) {
                const prior = await this.db.one('SELECT id, amount::float, status FROM payout_requests WHERE driver_id = $1 AND idempotency_key = $2', [driver.id, idempotencyKey], db);
                if (prior)
                    return { payout: prior, duplicate: true };
            }
            const bank = await this.db.one(`SELECT * FROM driver_bank_accounts WHERE driver_id = $1 AND disabled_at IS NULL AND ($2::uuid IS NULL OR id = $2) ORDER BY (id = $2) DESC NULLS LAST, is_default DESC LIMIT 1`, [driver.id, bankAccountId ?? null], db);
            if (!bank)
                throw new common_1.BadRequestException('Registrá una cuenta bancaria antes de solicitar un retiro');
            const payable = await this.ledger.account(db, 'driver_payable', userId);
            await db.query('SELECT id FROM ledger_accounts WHERE id = $1 FOR UPDATE', [payable]);
            const available = await this.ledger.liabilityBalance(payable, db);
            if (amount > available)
                throw new common_1.BadRequestException(`Saldo disponible insuficiente (${gs(available)})`);
            const snapshot = { bank_name: bank.bank_name, holder_name: bank.holder_name, holder_document: bank.holder_document, account_type: bank.account_type, account_number: bank.account_number, alias: bank.alias };
            const p = await this.db.one(`INSERT INTO payout_requests(driver_id, amount, status, bank_account_id, bank_snapshot, idempotency_key) VALUES ($1,$2,'pending',$3,$4,$5)
         RETURNING id, amount::float, status, created_at`, [driver.id, amount, bank.id, JSON.stringify(snapshot), idempotencyKey ?? null], db);
            await this.ledger.post(db, { type: 'payout', id: p.id, description: 'Retiro solicitado (fondos reservados)' }, [
                { account: payable, direction: 'debit', amount },
                { account: await this.ledger.account(db, 'driver_reserved', userId), direction: 'credit', amount },
            ]);
            await this.audit.log({ actor: userId, action: 'payout.request', entityType: 'payout', entityId: p.id, after: { amount, bank: bank.bank_name, last4: String(bank.account_number).slice(-4) }, ip: req?.ip }, db);
            return { payout: p, duplicate: false };
        });
        if (!out.duplicate) {
            this.events.toUser(userId, 'payout.status', { payoutId: out.payout.id, status: 'pending', amount });
            this.events.toStaff('payout.requested', { payoutId: out.payout.id, amount });
            await this.notifications.notify(userId, { title: 'Retiro solicitado', body: `Reservamos ${gs(amount)} de tu saldo. Te avisamos cuando se transfiera.`, url: '/conductor/', tag: `payout-${out.payout.id}` });
            await this.notifications.notifyStaff({ title: 'Nuevo retiro para procesar', body: `${gs(amount)} solicitado por un conductor.`, url: '/admin/#/retiros', tag: `payout-${out.payout.id}` });
        }
        return { ...out.payout, ...(await this.balances(userId)) };
    }
    adminList(status, limit = 100) {
        return this.db.many(`SELECT pr.id, pr.amount::float, pr.status, pr.created_at, pr.approved_at, pr.completed_at, pr.transferred_at, pr.transfer_reference, pr.reason,
              pr.bank_snapshot, d.id AS driver_id, d.user_id, u.phone, p.first_name, p.last_name,
              CASE WHEN pr.receipt_path LIKE 'upload:%' THEN substring(pr.receipt_path from 8) END AS receipt_upload_id,
              ap.first_name AS approved_by_name, cp.first_name AS completed_by_name
       FROM payout_requests pr JOIN drivers d ON d.id = pr.driver_id JOIN users u ON u.id = d.user_id
       LEFT JOIN user_profiles p ON p.user_id = d.user_id LEFT JOIN user_profiles ap ON ap.user_id = pr.approved_by
       LEFT JOIN user_profiles cp ON cp.user_id = pr.completed_by
       WHERE ($1::text IS NULL OR pr.status = $1)
       ORDER BY (pr.status IN ('pending','processing')) DESC, pr.created_at DESC LIMIT $2`, [status ?? null, limit]);
    }
    async approve(adminId, payoutId, req) {
        const p = await this.transition(payoutId, ['pending'], 'processing', async (db, row) => {
            await db.query(`UPDATE payout_requests SET status = 'processing', approved_by = $2, approved_at = now() WHERE id = $1`, [row.id, adminId]);
            await this.audit.log({ actor: adminId, action: 'payout.approve', entityType: 'payout', entityId: row.id, ip: req?.ip }, db);
        });
        await this.notifyDriver(p, 'processing', `Tu retiro de ${gs(p.amount)} está en proceso de transferencia.`);
        return { id: payoutId, status: 'processing' };
    }
    async complete(adminId, payoutId, input, req) {
        if (!input.receiptKey?.startsWith('upload:'))
            throw new common_1.BadRequestException('Adjuntá el comprobante de la transferencia');
        const up = await this.db.one('SELECT id FROM uploads WHERE id = $1 AND kind = $2', [input.receiptKey.slice(7), 'receipt']);
        if (!up)
            throw new common_1.BadRequestException('Comprobante inválido');
        const transferredAt = input.transferredAt ? new Date(input.transferredAt) : new Date();
        if (Number.isNaN(transferredAt.getTime()) || transferredAt.getTime() > Date.now() + 60_000)
            throw new common_1.BadRequestException('Fecha de transferencia inválida');
        const p = await this.transition(payoutId, ['processing'], 'completed', async (db, row) => {
            await db.query(`UPDATE payout_requests SET status = 'completed', transfer_reference = $2, transferred_at = $3, receipt_path = $4,
           completed_by = $5, completed_at = now(), processed_at = now(), updated_by = $5 WHERE id = $1`, [row.id, input.reference.trim(), transferredAt.toISOString(), input.receiptKey, adminId]);
            await this.ledger.post(db, { type: 'payout', id: row.id, description: 'Retiro transferido al conductor' }, [
                { account: await this.ledger.account(db, 'driver_reserved', row.user_id), direction: 'debit', amount: row.amount },
                { account: await this.ledger.account(db, 'bank_clearing'), direction: 'credit', amount: row.amount },
            ]);
            await this.audit.log({ actor: adminId, action: 'payout.complete', entityType: 'payout', entityId: row.id, after: { reference: input.reference, transferredAt, receipt: input.receiptKey }, ip: req?.ip }, db);
        });
        await this.notifyDriver(p, 'completed', `Transferimos ${gs(p.amount)} a tu cuenta (ref. ${input.reference.trim()}).`);
        return { id: payoutId, status: 'completed' };
    }
    async reject(adminId, payoutId, reason, failed, req) {
        if (!reason?.trim())
            throw new common_1.BadRequestException('El motivo es obligatorio');
        const to = failed ? 'failed' : 'rejected';
        const p = await this.transition(payoutId, ['pending', 'processing'], to, async (db, row) => {
            await db.query(`UPDATE payout_requests SET status = $2, reason = $3, processed_at = now(), updated_by = $4 WHERE id = $1`, [row.id, to, reason.trim(), adminId]);
            await this.ledger.post(db, { type: 'payout', id: row.id, description: `Retiro ${failed ? 'fallido' : 'rechazado'}: fondos devueltos a disponible` }, [
                { account: await this.ledger.account(db, 'driver_reserved', row.user_id), direction: 'debit', amount: row.amount },
                { account: await this.ledger.account(db, 'driver_payable', row.user_id), direction: 'credit', amount: row.amount },
            ]);
            await this.audit.log({ actor: adminId, action: `payout.${to}`, entityType: 'payout', entityId: row.id, after: { reason }, ip: req?.ip }, db);
        });
        await this.notifyDriver(p, to, `Tu retiro de ${gs(p.amount)} no se procesó: ${reason.trim()}. El monto volvió a tu saldo disponible.`);
        return { id: payoutId, status: to };
    }
    async transition(payoutId, from, to, apply) {
        return this.db.tx(async (db) => {
            const row = await this.db.one(`SELECT pr.id, pr.amount::float, pr.status, d.user_id FROM payout_requests pr JOIN drivers d ON d.id = pr.driver_id WHERE pr.id = $1 FOR UPDATE OF pr`, [payoutId], db);
            if (!row)
                throw new common_1.NotFoundException('Retiro no encontrado');
            if (!from.includes(row.status))
                throw new common_1.ConflictException(`El retiro está en estado ${row.status}; no puede pasar a ${to}`);
            await apply(db, row);
            return row;
        });
    }
    async notifyDriver(p, status, body) {
        this.events.toUser(p.user_id, 'payout.status', { payoutId: p.id, status, amount: p.amount });
        await this.notifications.notify(p.user_id, { title: status === 'completed' ? 'Retiro transferido' : status === 'processing' ? 'Retiro en proceso' : 'Retiro no procesado', body, url: '/conductor/', tag: `payout-${p.id}` });
    }
};
exports.PayoutsService = PayoutsService;
exports.PayoutsService = PayoutsService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [db_service_1.DbService,
        ledger_service_1.LedgerService,
        settings_service_1.SettingsService,
        audit_service_1.AuditService,
        events_gateway_1.EventsGateway,
        notifications_service_1.NotificationsService])
], PayoutsService);
//# sourceMappingURL=payouts.service.js.map