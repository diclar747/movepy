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
exports.LedgerService = void 0;
const common_1 = require("@nestjs/common");
const db_service_1 = require("../common/db.service");
let LedgerService = class LedgerService {
    constructor(db) {
        this.db = db;
    }
    async account(db, type, ownerUserId = null, currency = 'PYG') {
        const found = await this.db.one(`SELECT id FROM ledger_accounts WHERE account_type = $1 AND owner_user_id IS NOT DISTINCT FROM $2 AND currency = $3`, [type, ownerUserId, currency], db);
        if (found)
            return found.id;
        const created = await this.db.one(`INSERT INTO ledger_accounts(owner_user_id, account_type, currency) VALUES ($1,$2,$3) RETURNING id`, [ownerUserId, type, currency], db);
        return created.id;
    }
    async post(db, ref, entries) {
        const debit = entries.filter((e) => e.direction === 'debit').reduce((s, e) => s + e.amount, 0);
        const credit = entries.filter((e) => e.direction === 'credit').reduce((s, e) => s + e.amount, 0);
        if (Math.abs(debit - credit) > 0.001)
            throw new Error(`Asiento descuadrado ${debit} ≠ ${credit}`);
        const tx = await this.db.one(`INSERT INTO ledger_transactions(reference_type, reference_id, description) VALUES ($1,$2,$3) RETURNING id`, [ref.type, ref.id, ref.description], db);
        for (const e of entries.filter((x) => x.amount > 0)) {
            await db.query(`INSERT INTO ledger_entries(transaction_id, account_id, direction, amount) VALUES ($1,$2,$3,$4)`, [tx.id, e.account, e.direction, e.amount]);
        }
        return tx.id;
    }
    async liabilityBalance(accountId, db = this.db.pool) {
        const r = await this.db.one(`SELECT COALESCE(SUM(CASE direction WHEN 'credit' THEN amount ELSE -amount END),0)::float AS b
       FROM ledger_entries WHERE account_id = $1`, [accountId], db);
        return Number(r.b);
    }
};
exports.LedgerService = LedgerService;
exports.LedgerService = LedgerService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [db_service_1.DbService])
], LedgerService);
//# sourceMappingURL=ledger.service.js.map