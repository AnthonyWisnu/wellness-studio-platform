import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { Pool, PoolClient, QueryResultRow } from 'pg';
import { appLogger } from './logging/app-logger';

@Injectable()
export class Db implements OnModuleDestroy {
  readonly pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    max: 20,
    connectionTimeoutMillis: 10_000,
    idleTimeoutMillis: 30_000,
    statement_timeout: 15_000,
  });

  constructor() {
    this.pool.on('error', (error) => {
      appLogger.error('DbPool', 'Koneksi idle PostgreSQL mengalami galat', { error });
    });
  }

  query<T extends QueryResultRow = QueryResultRow>(sql: string, values: unknown[] = []) {
    return this.pool.query<T>(sql, values);
  }

  async transaction<T>(action: (client: PoolClient) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    let failed = false;
    try {
      await client.query('BEGIN');
      const result = await action(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      failed = true;
      await client.query('ROLLBACK').catch((rollbackError: unknown) => {
        appLogger.warn('DbTransaction', 'ROLLBACK gagal setelah transaksi error; koneksi akan dilepas paksa', {
          error: rollbackError,
        });
      });
      throw error;
    } finally {
      client.release(failed);
    }
  }

  async onModuleDestroy() {
    await this.pool.end();
  }
}
