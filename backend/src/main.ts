import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { Server } from 'node:http';
import { AppModule } from './module';
import { configureApp } from './bootstrap';
import { Db } from './shared/db';
import { PaymentsService } from './payments/payments';
import { HealthService } from './health/health';
import { LockersService } from './lockers/lockers';
import { appLogger } from './shared/logging/app-logger';
import { cleanupRateLimitTables } from './shared/rate-limit';
import { loadAppConfig } from './config/app-config';
import { isPayoutEncryptionConfigured } from './finance/payout-crypto';

process.on('unhandledRejection', (reason: unknown) => {
  appLogger.error('Process', 'Promise rejection tidak tertangani', { error: reason });
});

process.on('uncaughtException', (error: Error) => {
  appLogger.error('Process', 'Uncaught exception fatal pada proses backend', { error });
  process.exitCode = 1;
  setTimeout(() => process.exit(1), 500).unref();
});

const LOCK_PAYMENT_SWEEP = 94352721;
const LOCK_LOCKER_SWEEP = 94352722;
const LOCK_HEALTH_CLEANUP = 94352723;
const LOCK_RATELIMIT_CLEANUP = 94352724;

async function withAdvisoryLock(db: Db, lockId: number, taskName: string, fn: () => Promise<void>): Promise<void> {
  const client = await db.pool.connect();
  let locked = false;
  try {
    const res = await client.query<{ acquired: boolean }>('SELECT pg_try_advisory_lock($1) AS acquired', [lockId]);
    locked = Boolean(res.rows[0]?.acquired);
    if (!locked) return;
    await fn();
  } catch (error) {
    appLogger.warn('BackgroundWorker', `Galat saat menjalankan ${taskName}`, { error });
  } finally {
    if (locked) {
      await client.query('SELECT pg_advisory_unlock($1)', [lockId]).catch(() => undefined);
    }
    client.release();
  }
}

async function bootstrap() {
  const config = loadAppConfig();
  if (!isPayoutEncryptionConfigured()) {
    appLogger.warn('Bootstrap', 'Kunci enkripsi data pencairan (PAYOUT_DATA_KEY_ID / PAYOUT_DATA_KEYS) belum dikonfigurasi');
  }
  const app = await NestFactory.create(AppModule, { bodyParser: false });
  configureApp(app, config);

  const db = app.get(Db);
  const httpServer = (await app.listen(config.port, config.host)) as Server;
  httpServer.headersTimeout = 15_000;
  httpServer.requestTimeout = 30_000;
  httpServer.keepAliveTimeout = 65_000;

  const payments = app.get(PaymentsService);
  const lockers = app.get(LockersService);
  const health = app.get(HealthService);

  const runPaymentSweep = () =>
    withAdvisoryLock(db, LOCK_PAYMENT_SWEEP, 'sweep pembayaran & status sesi', async () => {
      await payments.expirePending();
      await payments.expirePendingPackages();
      await payments.expirePendingEvents();
      await payments.finishCompletedSessions();
    });

  const runLockerSweep = () =>
    withAdvisoryLock(db, LOCK_LOCKER_SWEEP, 'sweep pelepasan loker', async () => {
      await lockers.releaseExpired();
    });

  const runHealthCleanup = () =>
    withAdvisoryLock(db, LOCK_HEALTH_CLEANUP, 'pembersihan data kesehatan kedaluwarsa', async () => {
      await health.cleanup();
    });

  const runRateLimitCleanup = () =>
    withAdvisoryLock(db, LOCK_RATELIMIT_CLEANUP, 'pembersihan tabel rate limit & token reset', async () => {
      await cleanupRateLimitTables(db);
      await db.query(
        `DELETE FROM password_reset_tokens
         WHERE expires_at < now() - interval '1 day'
            OR (used_at IS NOT NULL AND used_at < now() - interval '7 days')`,
      );
    });

  void runPaymentSweep();
  void runLockerSweep();
  void runHealthCleanup();
  void runRateLimitCleanup();

  const sweep = setInterval(() => void runPaymentSweep(), 30_000);
  const lockerSweep = setInterval(() => void runLockerSweep(), 5 * 60_000);
  const healthSweep = setInterval(() => void runHealthCleanup(), 60 * 60_000);
  const rateLimitSweep = setInterval(() => void runRateLimitCleanup(), 60 * 60_000);
  sweep.unref();
  lockerSweep.unref();
  healthSweep.unref();
  rateLimitSweep.unref();

  const cleanupTimers = () => {
    clearInterval(sweep);
    clearInterval(lockerSweep);
    clearInterval(healthSweep);
    clearInterval(rateLimitSweep);
  };
  process.once('SIGTERM', cleanupTimers);
  process.once('SIGINT', cleanupTimers);
}

bootstrap().catch((error: unknown) => {
  appLogger.error('Bootstrap', 'Gagal menjalankan aplikasi backend', { error });
  process.exitCode = 1;
});
