import { Injectable } from '@nestjs/common';
import { Db, DbService } from './db.service';

@Injectable()
export class AuditService {
  constructor(private readonly db: DbService) {}

  async log(
    entry: { actor?: string | null; action: string; entityType: string; entityId?: string; before?: unknown; after?: unknown; ip?: string | null },
    db: Db = this.db.pool,
  ) {
    await db.query(
      `INSERT INTO audit_logs(actor_user_id, action, entity_type, entity_id, before_data, after_data, ip_address)
       VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [
        entry.actor ?? null,
        entry.action,
        entry.entityType,
        entry.entityId ?? null,
        entry.before === undefined ? null : JSON.stringify(entry.before),
        entry.after === undefined ? null : JSON.stringify(entry.after),
        normalizeIp(entry.ip),
      ],
    );
  }
}

function normalizeIp(ip?: string | null): string | null {
  if (!ip) return null;
  return ip.startsWith('::ffff:') ? ip.slice(7) : ip;
}
