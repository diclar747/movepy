import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { Pool, PoolClient, QueryResultRow } from 'pg';

export type Db = Pick<PoolClient, 'query'>;

@Injectable()
export class DbService implements OnModuleDestroy {
  private readonly logger = new Logger('Db');
  readonly pool = this.createPool();

  /**
   * Un error en una conexión ociosa (reinicio de PostgreSQL, failover, corte de red) no debe tumbar la API:
   * el pool descarta esa conexión y abre otra en la próxima consulta.
   */
  private createPool() {
    const pool = this.buildPool();
    pool.on('error', (err) => this.logger.warn(`Conexión a PostgreSQL descartada: ${err.message}`));
    return pool;
  }

  private buildPool() {
    return new Pool({
      connectionString: process.env.DATABASE_URL,
      // PGlite (base local sin Docker) atiende una sola conexión; Postgres real puede usar más.
      max: Number(process.env.PG_POOL_MAX ?? 10),
      // Si una consulta pide conexión dentro de una transacción con el pool agotado, falla en vez de colgarse.
      connectionTimeoutMillis: Number(process.env.PG_CONNECT_TIMEOUT_MS ?? 10000),
    });
  }

  async many<T extends QueryResultRow = any>(sql: string, params: unknown[] = [], db: Db = this.pool): Promise<T[]> {
    return (await db.query<T>(sql, params)).rows;
  }

  async one<T extends QueryResultRow = any>(sql: string, params: unknown[] = [], db: Db = this.pool): Promise<T | undefined> {
    return (await db.query<T>(sql, params)).rows[0];
  }

  async tx<T>(fn: (db: PoolClient) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const result = await fn(client);
      await client.query('COMMIT');
      return result;
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  }

  async onModuleDestroy() {
    await this.pool.end();
  }
}
