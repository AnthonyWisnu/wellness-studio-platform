import 'reflect-metadata';
import assert from 'node:assert/strict';
import test from 'node:test';
import { randomBytes } from 'node:crypto';
import { resolve } from 'node:path';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { loadAppConfig, parseTrustProxy } from '../src/config/app-config';
import { escapeLike, isValidGoogleMapsUrl } from '../src/shared/validators/input-helpers';
import {
  CUSTOMER_ABSOLUTE_SESSION_MS,
  isSessionExpiredAbsolute,
  STAFF_ABSOLUTE_SESSION_MS,
} from '../src/shared/security';
import { CreateEventDto } from '../src/events/events.dto';
import { WithdrawalFilterDto } from '../src/finance/withdrawals';
import { ClassTypeDto } from '../src/catalog/admin.dto';

function validProdEnv(): NodeJS.ProcessEnv {
  const midtransKey = randomBytes(32).toString('base64');
  const healthKey = randomBytes(32).toString('base64');
  const payoutKey = randomBytes(32).toString('base64');
  return {
    NODE_ENV: 'production',
    PORT: '3000',
    HOST: '0.0.0.0',
    DATABASE_URL: 'postgresql://wellness_app:kuatsekali@db:5432/wellness',
    SESSION_SECRET: randomBytes(32).toString('hex'),
    FRONTEND_ORIGIN: 'https://studio.example.id',
    PUBLIC_APP_URL: 'https://studio.example.id',
    TRUST_PROXY: '1',
    MIDTRANS_ENV: 'production',
    MIDTRANS_SETTINGS_KEY: midtransKey,
    HEALTH_DATA_KEY_ID: 'prod-v1',
    HEALTH_DATA_KEYS: JSON.stringify({ 'prod-v1': healthKey }),
    PAYOUT_DATA_KEY_ID: 'payout-v1',
    PAYOUT_DATA_KEYS: JSON.stringify({ 'payout-v1': payoutKey }),
    MEDIA_STORAGE_DIR: resolve('var-lib-wellness-uploads'),
  };
}

test('loadAppConfig menerima konfigurasi produksi valid dan menonaktifkan Swagger', () => {
  const cfg = loadAppConfig(validProdEnv());
  assert.equal(cfg.isProduction, true);
  assert.equal(cfg.enableSwagger, false);
  assert.deepEqual(cfg.frontendOrigins, ['https://studio.example.id']);
  assert.equal(cfg.trustProxy, 1);
  assert.equal(cfg.midtransEnv, 'production');
});

test('loadAppConfig menolak wildcard CORS, HTTP di produksi, kunci identik, dan TRUST_PROXY=true', () => {
  const wildcard = validProdEnv();
  wildcard.FRONTEND_ORIGIN = '*';
  assert.throws(() => loadAppConfig(wildcard), /wildcard/);

  const httpOrigin = validProdEnv();
  httpOrigin.FRONTEND_ORIGIN = 'http://studio.example.id';
  assert.throws(() => loadAppConfig(httpOrigin), /HTTPS/);

  const sameKeys = validProdEnv();
  sameKeys.HEALTH_DATA_KEYS = JSON.stringify({ 'prod-v1': sameKeys.MIDTRANS_SETTINGS_KEY });
  assert.throws(() => loadAppConfig(sameKeys), /berbeda/);

  const samePayoutKey = validProdEnv();
  samePayoutKey.PAYOUT_DATA_KEYS = JSON.stringify({ 'payout-v1': samePayoutKey.MIDTRANS_SETTINGS_KEY });
  assert.throws(() => loadAppConfig(samePayoutKey), /berbeda/);

  const relMediaDir = validProdEnv();
  relMediaDir.MEDIA_STORAGE_DIR = 'uploads';
  assert.throws(() => loadAppConfig(relMediaDir), /absolut/);

  assert.throws(() => parseTrustProxy('true', true), /permisif/);
  assert.equal(parseTrustProxy('172.20.0.0/16', true), '172.20.0.0/16');
});

test('isSessionExpiredAbsolute menegakkan batas 24 jam staf dan 7 hari pelanggan', () => {
  const now = 1_700_000_000_000;
  assert.equal(isSessionExpiredAbsolute('superadmin', now - STAFF_ABSOLUTE_SESSION_MS + 1000, now), false);
  assert.equal(isSessionExpiredAbsolute('superadmin', now - STAFF_ABSOLUTE_SESSION_MS - 1000, now), true);
  assert.equal(isSessionExpiredAbsolute('admin', now - STAFF_ABSOLUTE_SESSION_MS - 1, now), true);
  assert.equal(isSessionExpiredAbsolute('customer', now - STAFF_ABSOLUTE_SESSION_MS - 1, now), false);
  assert.equal(isSessionExpiredAbsolute('customer', now - CUSTOMER_ABSOLUTE_SESSION_MS - 1, now), true);
});

test('isValidGoogleMapsUrl dan CreateEventDto menolak skema berbahaya serta menerima Google Maps HTTPS', async () => {
  assert.equal(isValidGoogleMapsUrl('https://maps.app.goo.gl/abc123'), true);
  assert.equal(isValidGoogleMapsUrl('https://www.google.com/maps/place/Sanur'), true);
  assert.equal(isValidGoogleMapsUrl('javascript:alert(1)'), false);
  assert.equal(isValidGoogleMapsUrl('http://maps.app.goo.gl/abc123'), false);
  assert.equal(isValidGoogleMapsUrl('https://evil.example.com/maps'), false);

  const badEvent = plainToInstance(CreateEventDto, {
    title: 'Event Uji',
    locationName: 'Sanur',
    locationMapsUrl: 'javascript:alert(1)',
    startDate: '2026-12-01',
    endDate: '2026-12-01',
    activities: [{ title: 'Yoga', startTime: '07:00', endTime: '08:00', capacity: 20, priceIdr: 0 }],
  });
  const errors = await validate(badEvent);
  assert.equal(errors.length > 0, true);
});

test('WithdrawalFilterDto, ClassTypeDto, dan escapeLike memvalidasi dan mensterilkan input', async () => {
  const okFilter = plainToInstance(WithdrawalFilterDto, { status: 'pending' });
  assert.equal((await validate(okFilter)).length, 0);
  const badFilter = plainToInstance(WithdrawalFilterDto, { status: 'hacked' });
  assert.equal((await validate(badFilter)).length > 0, true);

  const overflowClass = plainToInstance(ClassTypeDto, {
    title: 'Yoga Uji',
    category: 'Yoga',
    level: 'beginner',
    description: 'Deskripsi aman',
    durationMinutes: 60,
    defaultCapacity: 10,
    defaultPriceIdr: 3_000_000_000,
  });
  assert.equal((await validate(overflowClass)).length > 0, true);

  assert.equal(escapeLike('100%_test\\path'), '100\\%\\_test\\\\path');
});
