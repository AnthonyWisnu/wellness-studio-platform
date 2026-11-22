import 'reflect-metadata';
import assert from 'node:assert/strict';
import test from 'node:test';
import { ArgumentsHost, BadRequestException, ForbiddenException, ServiceUnavailableException } from '@nestjs/common';
import { GlobalExceptionFilter } from '../src/shared/filters/global-exception.filter';
import { redactSensitive, redactString } from '../src/shared/logging/app-logger';
import { correlationIdMiddleware } from '../src/shared/middleware/correlation-id.middleware';
import { assertAnyPermission, AuthRequest } from '../src/shared/security';

function makeHost(correlationId?: string) {
  let capturedStatus = 0;
  let capturedBody: Record<string, unknown> | null = null;
  const headers: Record<string, string> = {};
  const req = {
    method: 'POST',
    path: '/api/v1/test',
    correlationId,
    headers: {},
  } as unknown as AuthRequest;
  const res = {
    setHeader(name: string, value: string) {
      headers[name.toLowerCase()] = value;
    },
    status(code: number) {
      capturedStatus = code;
      return this;
    },
    json(payload: Record<string, unknown>) {
      capturedBody = payload;
      return this;
    },
  };
  const host = {
    switchToHttp: () => ({
      getRequest: () => req,
      getResponse: () => res,
    }),
  } as unknown as ArgumentsHost;
  return {
    host,
    getResult: () => ({ status: capturedStatus, body: capturedBody, headers }),
  };
}

test('GlobalExceptionFilter menyembunyikan detail internal dan menyertakan correlationId pada error 500', () => {
  const filter = new GlobalExceptionFilter();
  const { host, getResult } = makeHost('req-corr-12345678');
  const internalErr = new Error('SELECT * FROM app_users WHERE password_hash = secret at /srv/app/src/db.ts:42');

  filter.catch(internalErr, host);
  const { status, body, headers } = getResult();

  assert.equal(status, 500);
  assert.ok(body);
  assert.equal(body.statusCode, 500);
  assert.equal(body.errorCode, 'INTERNAL_SERVER_ERROR');
  assert.equal(body.correlationId, 'req-corr-12345678');
  assert.equal(headers['x-request-id'], 'req-corr-12345678');
  assert.doesNotMatch(String(body.message), /SELECT|app_users|password_hash|\/srv\/app/i);
  assert.equal('stack' in body, false);
});

test('GlobalExceptionFilter memetakan kode error PostgreSQL tanpa membocorkan skema database', () => {
  const filter = new GlobalExceptionFilter();
  const cases = [
    { code: '22P02', expectedStatus: 400, expectedCode: 'INVALID_IDENTIFIER' },
    { code: '22003', expectedStatus: 400, expectedCode: 'VALUE_OUT_OF_RANGE' },
    { code: '23505', expectedStatus: 409, expectedCode: 'RESOURCE_CONFLICT' },
    { code: '23503', expectedStatus: 409, expectedCode: 'RELATION_CONFLICT' },
    { code: '57014', expectedStatus: 503, expectedCode: 'SERVICE_TEMPORARILY_UNAVAILABLE' },
  ];

  for (const c of cases) {
    const { host, getResult } = makeHost('pg-corr-98765432');
    filter.catch({ code: c.code, detail: 'Key (email)=(a@b.c) already exists in table app_users' }, host);
    const { status, body } = getResult();
    assert.equal(status, c.expectedStatus);
    assert.equal(body?.errorCode, c.expectedCode);
    assert.equal(body?.correlationId, 'pg-corr-98765432');
    assert.doesNotMatch(String(body?.message), /app_users|email|Key/i);
  }
});

test('GlobalExceptionFilter meneruskan pesan 4xx dan 503 aman beserta errorCode', () => {
  const filter = new GlobalExceptionFilter();

  const bad = makeHost('bad-corr-11111111');
  filter.catch(new BadRequestException(['Email tidak valid', 'Nama terlalu pendek']), bad.host);
  assert.equal(bad.getResult().status, 400);
  assert.equal(bad.getResult().body?.errorCode, 'BAD_REQUEST');
  assert.equal(bad.getResult().body?.message, 'Email tidak valid, Nama terlalu pendek');

  const unavail = makeHost('svc-corr-22222222');
  filter.catch(new ServiceUnavailableException('Layanan pembayaran sementara sibuk'), unavail.host);
  assert.equal(unavail.getResult().status, 503);
  assert.equal(unavail.getResult().body?.errorCode, 'SERVICE_UNAVAILABLE');
  assert.equal(unavail.getResult().body?.message, 'Layanan pembayaran sementara sibuk');
});

test('redactSensitive menyamarkan field sensitif, token inline, dan menangani referensi melingkar', () => {
  const circular: Record<string, unknown> = {
    password: 'rahasia-pengguna-123',
    serverKey: 'Mid-server-fixture-secret',
    signatureKey: 'Mid-server-fixture~sig',
    accountNumber: '8820192831',
    healthNote: 'cedera lutut',
    nested: { cookie: 'wellness.sid=abc', safeField: 'ok' },
  };
  circular.self = circular;

  const redacted = redactSensitive(circular) as Record<string, unknown>;
  assert.equal(redacted.password, '[REDACTED]');
  assert.equal(redacted.serverKey, '[REDACTED]');
  assert.equal(redacted.signatureKey, '[REDACTED]');
  assert.equal(redacted.accountNumber, '[REDACTED]');
  assert.equal(redacted.healthNote, '[REDACTED]');
  assert.equal((redacted.nested as Record<string, unknown>).cookie, '[REDACTED]');
  assert.equal((redacted.nested as Record<string, unknown>).safeField, 'ok');
  assert.equal(redacted.self, '[CIRCULAR]');

  const line = redactString(
    'Auth Bearer tok123 dan health:v1:k1:aaa:bbb:ccc serta SB-Mid-server-xyz~tail99',
  );
  assert.doesNotMatch(line, /tok123|aaa:bbb:ccc|xyz|tail99/);
});

test('correlationIdMiddleware menerima X-Request-Id aman dan membuat UUID bila tidak valid', () => {
  const headersA: Record<string, string> = {};
  const reqA = { headers: { 'x-request-id': 'client-req-123456' } } as unknown as AuthRequest;
  correlationIdMiddleware(
    reqA,
    { setHeader: (k: string, v: string) => { headersA[k] = v; } } as never,
    () => undefined,
  );
  assert.equal(reqA.correlationId, 'client-req-123456');
  assert.equal(headersA['X-Request-Id'], 'client-req-123456');

  const headersB: Record<string, string> = {};
  const reqB = { headers: { 'x-request-id': 'bad\r\nheader injection' } } as unknown as AuthRequest;
  correlationIdMiddleware(
    reqB,
    { setHeader: (k: string, v: string) => { headersB[k] = v; } } as never,
    () => undefined,
  );
  assert.match(reqB.correlationId ?? '', /^[0-9a-f-]{36}$/i);
  assert.equal(headersB['X-Request-Id'], reqB.correlationId);
});

test('assertAnyPermission tidak membocorkan nama kunci izin internal pada pesan 403', () => {
  const req = {
    actor: {
      id: '00000000-0000-0000-0000-000000000002',
      email: 'staff@example.id',
      full_name: 'Staf',
      role: 'admin',
      password_change_required: false,
      permissions: ['lockers'],
    },
  } as unknown as AuthRequest;

  assert.throws(
    () => assertAnyPermission(req, 'finance_payouts', 'staff_management'),
    (error: unknown) => {
      assert.ok(error instanceof ForbiddenException);
      assert.equal(error.message, 'Akses ditolak');
      assert.doesNotMatch(error.message, /finance_payouts|staff_management/);
      return true;
    },
  );
});
