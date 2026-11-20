import 'reflect-metadata';
import { randomBytes, randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { Pool } from 'pg';
import request from 'supertest';
import { AppModule } from '../../src/module';
import { configureApp } from '../../src/bootstrap';
import { loadAppConfig } from '../../src/config/app-config';
import { Db } from '../../src/shared/db';
import { hashPassword } from '../../src/shared/security';
import { encryptServerKey } from '../../src/payments/payment-settings';

export type IntegrationHarness = {
  app: INestApplication;
  db: Db;
  mediaDir: string;
  server: ReturnType<INestApplication['getHttpServer']>;
  close: () => Promise<void>;
  reset: () => Promise<void>;
};

function resolveTestDatabaseUrl(): string {
  const url = process.env.TEST_DATABASE_URL?.trim();
  if (!url) {
    throw new Error(
      'TEST_DATABASE_URL wajib disetel ke database PostgreSQL uji terpisah (mis. postgresql://wellness_test:wellness_test_pw@127.0.0.1:55439/wellness_test). Jalankan: docker compose -f backend/compose.test.yaml up -d',
    );
  }
  const parsed = new URL(url);
  const dbName = parsed.pathname.replace(/^\//, '');
  if (!/test/i.test(dbName) && process.env.ALLOW_INTEGRATION_RESET !== '1') {
    throw new Error(
      `Demi keamanan, nama database TEST_DATABASE_URL ('${dbName}') harus mengandung kata 'test' agar tidak menghapus data dev/prod.`,
    );
  }
  return url;
}

async function applyMigrations(databaseUrl: string): Promise<void> {
  const pool = new Pool({ connectionString: databaseUrl });
  const client = await pool.connect();
  try {
    await client.query('SELECT pg_advisory_lock(94352799)');
    await client.query(
      'CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())',
    );
    const migrationsDir = join(process.cwd(), 'migrations');
    const files = (await readdir(migrationsDir)).filter((f) => f.endsWith('.sql')).sort();
    for (const name of files) {
      const applied = await client.query('SELECT 1 FROM schema_migrations WHERE name = $1', [name]);
      if (applied.rowCount) continue;
      const sql = await readFile(join(migrationsDir, name), 'utf8');
      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [name]);
        await client.query('COMMIT');
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      }
    }
  } finally {
    await client.query('SELECT pg_advisory_unlock(94352799)').catch(() => undefined);
    client.release();
    await pool.end();
  }
}

export async function createIntegrationHarness(): Promise<IntegrationHarness> {
  const databaseUrl = resolveTestDatabaseUrl();
  const mediaDir = mkdtempSync(join(tmpdir(), 'wellness-int-media-'));

  process.env.NODE_ENV = 'test';
  process.env.DATABASE_URL = databaseUrl;
  process.env.SESSION_SECRET = randomBytes(32).toString('hex');
  process.env.FRONTEND_ORIGIN = 'http://127.0.0.1:5173';
  process.env.PUBLIC_APP_URL = 'http://127.0.0.1:5173';
  process.env.ENABLE_SWAGGER = 'false';
  process.env.MIDTRANS_ENV = 'sandbox';
  process.env.MIDTRANS_SETTINGS_KEY = randomBytes(32).toString('base64');
  delete process.env.MIDTRANS_SETTINGS_KEY_ID;
  delete process.env.MIDTRANS_SETTINGS_KEYS;
  process.env.HEALTH_DATA_KEY_ID = 'test-h1';
  process.env.HEALTH_DATA_KEYS = JSON.stringify({ 'test-h1': randomBytes(32).toString('base64') });
  process.env.PAYOUT_DATA_KEY_ID = 'test-p1';
  process.env.PAYOUT_DATA_KEYS = JSON.stringify({ 'test-p1': randomBytes(32).toString('base64') });
  process.env.MEDIA_STORAGE_DIR = mediaDir;
  process.env.HEALTH_SNAPSHOT_RETENTION_DAYS = '90';

  await applyMigrations(databaseUrl);

  const config = loadAppConfig(process.env);
  const app = await NestFactory.create(AppModule, { bodyParser: false, logger: false });
  configureApp(app, config);
  await app.init();

  const db = app.get(Db);
  const server = app.getHttpServer();

  const reset = async () => {
    await db.query(`
      INSERT INTO studio (id, name, slug, timezone)
      VALUES (1, 'Wellness Test Studio', 'wellness-test', 'Asia/Makassar')
      ON CONFLICT (id) DO NOTHING
    `);
    await db.query(`
      INSERT INTO studio_policy (studio_id)
      VALUES (1)
      ON CONFLICT (studio_id) DO NOTHING
    `);
    await db.query('UPDATE studio SET logo_media_id = NULL, hero_media_id = NULL WHERE id = 1');
    await db.query('UPDATE app_users SET avatar_media_id = NULL');

    const tablesInOrder = [
      'audit_logs',
      'payment_webhook_logs',
      'user_consents',
      'auth_login_attempts',
      'rate_limit_buckets',
      '"session"',
      'lobby_check_ins',
      'attendance_corrections',
      'attendance',
      'health_snapshots',
      'health_profile_revisions',
      'health_profiles',
      'locker_assignments',
      'lockers',
      'wallet_withdrawals',
      'wallet_entries',
      'payment_transactions',
      'event_registrations',
      'event_activities',
      'community_events',
      'bookings',
      'class_sessions',
      'schedule_rules',
      'class_types',
      'memberships',
      'package_purchases',
      'wallet_accounts',
      'studio_gallery',
      'site_content_media',
      'site_publications',
      'payment_settings',
      'media_assets',
      'app_users',
    ];
    for (const table of tablesInOrder) {
      await db.query(`DELETE FROM ${table}`);
    }
  };

  await reset();

  return {
    app,
    db,
    mediaDir,
    server,
    reset,
    close: async () => {
      await app.close();
      rmSync(mediaDir, { recursive: true, force: true });
    },
  };
}

export async function getCsrfToken(agent: ReturnType<typeof request.agent>): Promise<string> {
  const res = await agent.get('/api/v1/auth/csrf').expect(200);
  return (res.body as { token: string }).token;
}

export async function loginAs(
  server: ReturnType<INestApplication['getHttpServer']>,
  email: string,
  password: string,
): Promise<{ agent: ReturnType<typeof request.agent>; csrf: string }> {
  const agent = request.agent(server);
  const csrf = await getCsrfToken(agent);
  await agent
    .post('/api/v1/auth/login')
    .set('x-csrf-token', csrf)
    .send({ email, password })
    .expect(200);
  const postLoginCsrf = await getCsrfToken(agent);
  return { agent, csrf: postLoginCsrf };
}

export async function seedUser(
  db: Db,
  opts: {
    email: string;
    fullName: string;
    password: string;
    role: 'customer' | 'coach' | 'admin' | 'finance' | 'superadmin';
    permissions?: string[];
    balanceIdr?: number;
    rawPasswordHash?: string;
  },
): Promise<{ id: string; email: string; password: string }> {
  const hash = opts.rawPasswordHash ?? (await hashPassword(opts.password));
  const res = await db.query<{ id: string }>(
    `INSERT INTO app_users (email, full_name, role, password_hash, permissions)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id`,
    [opts.email.toLowerCase(), opts.fullName, opts.role, hash, opts.permissions ?? []],
  );
  const id = res.rows[0].id;
  if (opts.role === 'customer') {
    await db.query('INSERT INTO wallet_accounts (customer_id, balance_idr) VALUES ($1, $2)', [
      id,
      opts.balanceIdr ?? 0,
    ]);
  }
  return { id, email: opts.email.toLowerCase(), password: opts.password };
}

export async function seedClassSession(
  db: Db,
  opts: {
    coachId: string;
    title?: string;
    capacity: number;
    priceIdr: number;
    hoursFromNow?: number;
  },
): Promise<{ classTypeId: string; sessionId: string }> {
  const hours = opts.hoursFromNow ?? 48;
  const ct = await db.query<{ id: string }>(
    `INSERT INTO class_types (title, category, level, description, duration_minutes, default_capacity, default_price_idr)
     VALUES ($1, 'Yoga', 'beginner', 'Kelas uji integrasi', 60, $2, $3)
     RETURNING id`,
    [opts.title ?? `Yoga Test ${randomUUID().slice(0, 6)}`, opts.capacity, opts.priceIdr],
  );
  const startsAt = new Date(Date.now() + hours * 3600_000);
  const endsAt = new Date(startsAt.getTime() + 60 * 60_000);
  const localDate = startsAt.toISOString().slice(0, 10);
  const sess = await db.query<{ id: string }>(
    `INSERT INTO class_sessions (class_type_id, coach_id, local_date, starts_at, ends_at, status, capacity, price_idr)
     VALUES ($1, $2, $3::date, $4, $5, 'scheduled', $6, $7)
     RETURNING id`,
    [ct.rows[0].id, opts.coachId, localDate, startsAt, endsAt, opts.capacity, opts.priceIdr],
  );
  return { classTypeId: ct.rows[0].id, sessionId: sess.rows[0].id };
}

export async function seedMidtransSettings(
  db: Db,
  merchantId = 'G123456789',
  clientKey = 'SB-Mid-client-integration-test',
  serverKey = 'SB-Mid-server-integration-test',
): Promise<{ merchantId: string; clientKey: string; serverKey: string }> {
  const enc = encryptServerKey(serverKey);
  await db.query(
    `INSERT INTO payment_settings
       (studio_id, merchant_id, client_key, key_id, server_key_nonce, server_key_ciphertext, server_key_tag)
     VALUES (1, $1, $2, $3, $4, $5, $6)
     ON CONFLICT (studio_id) DO UPDATE
       SET merchant_id=$1, client_key=$2, key_id=$3, server_key_nonce=$4, server_key_ciphertext=$5, server_key_tag=$6`,
    [merchantId, clientKey, enc.keyId, enc.nonce, enc.ciphertext, enc.tag],
  );
  return { merchantId, clientKey, serverKey };
}

export function makeValidPngBuffer(): Buffer {
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    Buffer.from([0, 0, 0, 13]),
    Buffer.from('IHDR', 'ascii'),
    Buffer.alloc(16),
  ]);
}
