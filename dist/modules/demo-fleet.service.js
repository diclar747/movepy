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
exports.DemoFleetService = void 0;
const common_1 = require("@nestjs/common");
const jwt_1 = require("@nestjs/jwt");
const db_service_1 = require("../common/db.service");
let DemoFleetService = class DemoFleetService {
    constructor(db, jwt) {
        this.db = db;
        this.jwt = jwt;
        this.logger = new common_1.Logger('DemoFleet');
        this.busy = false;
        this.tick = 0;
        this.progress = new Map();
        this.base = `http://127.0.0.1:${process.env.PORT ?? 3000}/v1`;
    }
    onModuleInit() {
        if (process.env.DEMO_FLEET !== 'true' || process.env.NODE_ENV === 'production')
            return;
        this.logger.log('Flota demo activa');
        this.timer = setInterval(() => this.run().catch((e) => this.logger.warn(e.message)), 2500);
    }
    onModuleDestroy() { clearInterval(this.timer); }
    async run() {
        if (this.busy)
            return;
        this.busy = true;
        try {
            this.tick++;
            if (this.tick % 3 === 1)
                await this.wander();
            const bots = await this.db.many(`SELECT d.id, d.user_id, u.phone FROM drivers d JOIN users u ON u.id = d.user_id
         JOIN driver_preferences p ON p.driver_id = d.id WHERE p.notes = 'demo-fleet' AND d.status = 'approved'`);
            for (const bot of bots)
                await this.drive(bot);
        }
        finally {
            this.busy = false;
        }
    }
    get enabled() { return process.env.DEMO_FLEET === 'true' && process.env.NODE_ENV !== 'production'; }
    async summon(point, category) {
        if (!this.enabled)
            return 0;
        const r = await this.db.pool.query(`UPDATE driver_locations dl SET is_online = true, updated_at = now(),
         position = ST_Project(ST_MakePoint($1, $2)::geography, 500 + random() * 1000, radians(random() * 360))
       WHERE dl.driver_id IN (
         SELECT d.id FROM drivers d JOIN driver_preferences p ON p.driver_id = d.id JOIN vehicles v ON v.driver_id = d.id
         WHERE p.notes = 'demo-fleet' AND d.status = 'approved' AND v.category = $3
           AND NOT EXISTS (SELECT 1 FROM trips t WHERE t.driver_id = d.id AND t.status IN ('accepted','driver_arriving','driver_arrived','in_progress'))
           AND NOT EXISTS (SELECT 1 FROM bookings b WHERE b.driver_id = d.id AND b.status IN ('requested','payment_pending') AND b.expires_at > now())
         ORDER BY random() LIMIT 3)`, [point.lng, point.lat, category]);
        if (r.rowCount)
            this.logger.log(`${r.rowCount} conductores demo enviados cerca de ${point.lat.toFixed(4)}, ${point.lng.toFixed(4)}`);
        return r.rowCount ?? 0;
    }
    async wander() {
        await this.db.pool.query(`UPDATE driver_locations dl SET updated_at = now(),
         position = CASE WHEN p.notes = 'demo-fleet' THEN ST_MakePoint(
             ST_X(dl.position::geometry) + (random() - 0.5) * 0.0018,
             ST_Y(dl.position::geometry) + (random() - 0.5) * 0.0018)::geography
           ELSE dl.position END
       FROM driver_preferences p
       WHERE p.driver_id = dl.driver_id AND p.notes IN ('demo-fleet','demo-driver') AND dl.is_online
         AND NOT EXISTS (SELECT 1 FROM trips t WHERE t.driver_id = dl.driver_id AND t.status IN ('accepted','driver_arriving','driver_arrived','in_progress'))`);
    }
    async drive(bot) {
        const token = this.jwt.sign({ sub: bot.user_id, phone: bot.phone, typ: 'access' }, { secret: process.env.JWT_ACCESS_SECRET, expiresIn: '2m' });
        const api = async (method, path, body) => {
            const res = await fetch(this.base + path, {
                method, headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
                body: body === undefined ? undefined : JSON.stringify(body),
            });
            if (!res.ok)
                throw new Error(`${method} ${path} → ${res.status} ${await res.text()}`);
            return res.json();
        };
        const me = await api('GET', '/drivers/me');
        if (me.pendingOffer) {
            const offered = await this.db.one(`SELECT offered_at < now() - interval '4 seconds' AS ready FROM bookings WHERE id = $1`, [me.pendingOffer.booking_id]);
            if (offered?.ready)
                await api('POST', `/bookings/${me.pendingOffer.booking_id}/accept`);
            return;
        }
        const trip = me.activeTrip;
        if (!trip)
            return;
        const here = { lat: me.location.lat, lng: me.location.lng };
        const pickup = { lat: trip.pickup_lat, lng: trip.pickup_lng };
        const dest = { lat: trip.dest_lat, lng: trip.dest_lng };
        const key = `${trip.trip_id}:${trip.status}`;
        let prog = this.progress.get(key);
        if (trip.status === 'accepted') {
            await api('POST', `/trips/${trip.trip_id}/arriving`);
            return;
        }
        if (trip.status === 'driver_arriving') {
            if (!prog)
                this.progress.set(key, (prog = { path: line(here, pickup, 8), step: 0, wait: 0 }));
            if (prog.step < prog.path.length) {
                await api('PUT', '/drivers/location', { ...prog.path[prog.step++], accuracyM: 6 });
                return;
            }
            this.progress.delete(key);
            await api('POST', `/trips/${trip.trip_id}/arrived`);
            return;
        }
        if (trip.status === 'driver_arrived') {
            if (!prog)
                this.progress.set(key, (prog = { path: [], step: 0, wait: 0 }));
            if (prog.wait++ < 3)
                return;
            this.progress.delete(key);
            const pin = await this.db.one('SELECT start_pin FROM trips WHERE id = $1', [trip.trip_id]);
            await api('POST', `/trips/${trip.trip_id}/start`, { pin: pin?.start_pin });
            return;
        }
        if (trip.status === 'in_progress') {
            if (!prog)
                this.progress.set(key, (prog = { path: line(pickup, dest, 14), step: 0, wait: 0 }));
            if (prog.step < prog.path.length) {
                await api('PUT', '/drivers/location', { ...prog.path[prog.step++], accuracyM: 6 });
                return;
            }
            this.progress.delete(key);
            await api('POST', `/trips/${trip.trip_id}/finish`);
        }
    }
};
exports.DemoFleetService = DemoFleetService;
exports.DemoFleetService = DemoFleetService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [db_service_1.DbService, jwt_1.JwtService])
], DemoFleetService);
function line(a, b, steps) {
    const out = [];
    const bend = 0.12;
    for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        const off = Math.sin(Math.PI * t) * bend;
        out.push({
            lat: +(a.lat + (b.lat - a.lat) * t + (b.lng - a.lng) * off * 0.3).toFixed(6),
            lng: +(a.lng + (b.lng - a.lng) * t - (b.lat - a.lat) * off * 0.3).toFixed(6),
        });
    }
    return out;
}
//# sourceMappingURL=demo-fleet.service.js.map