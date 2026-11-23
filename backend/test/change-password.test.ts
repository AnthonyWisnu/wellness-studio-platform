import 'reflect-metadata';
import assert from 'node:assert/strict';
import test from 'node:test';
import { randomUUID } from 'node:crypto';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { AuthService } from '../src/auth/services/auth.service';
import { ChangePasswordDto } from '../src/auth/dto/auth.dto';
import { AuditService } from '../src/shared/audit.service';
import { hashPassword, type Actor, type AuthRequest } from '../src/shared/security';
import { MailService } from '../src/mail/mail.service';
import type { Db } from '../src/shared/db';

function makeAuthReq(role: Actor['role'], sid = 'sid-old'): AuthRequest {
  const actor: Actor = {
    id: randomUUID(),
    email: `${role}@studio.example.id`,
    full_name: `Akun ${role}`,
    role,
    password_change_required: false,
  };
  const session: Record<string, unknown> = {
    userId: actor.id,
    createdAt: Date.now(),
    regenerate(cb: (err?: unknown) => void) {
      req.sessionID = 'sid-rotated';
      cb();
    },
  };
  const req = {
    actor,
    session,
    sessionID: sid,
    ip: '127.0.0.1',
    headers: { 'user-agent': 'node-test' },
  } as unknown as AuthRequest;
  return req;
}

test('ChangePasswordDto: validasi panjang 12-128 karakter, bukan spasi saja, dan menolak field asing', async () => {
  const short = plainToInstance(ChangePasswordDto, {
    currentPassword: 'PasswordLama123!',
    newPassword: 'pendek',
  });
  assert.equal((await validate(short)).length > 0, true);

  const blank = plainToInstance(ChangePasswordDto, {
    currentPassword: 'PasswordLama123!',
    newPassword: '            ',
  });
  assert.equal((await validate(blank)).length > 0, true);

  const extra = plainToInstance(ChangePasswordDto, {
    currentPassword: 'PasswordLama123!',
    newPassword: 'PasswordBaruKuat123!',
    isAdmin: true,
  });
  assert.equal((await validate(extra, { whitelist: true, forbidNonWhitelisted: true })).length > 0, true);

  const valid = plainToInstance(ChangePasswordDto, {
    currentPassword: 'PasswordLama123!',
    newPassword: 'PasswordBaruKuat123!',
  });
  assert.equal((await validate(valid, { whitelist: true, forbidNonWhitelisted: true })).length, 0);
});

for (const role of ['superadmin', 'admin', 'coach', 'customer'] as const) {
  test(`AuthService.changePassword berhasil untuk peran ${role}, merotasi sesi, mencabut sesi lain, dan mengirim email non-blocking`, async () => {
    const oldPassword = 'SandiLamaStudio123!';
    const newPassword = 'SandiBaruStudio987!';
    const storedHash = await hashPassword(oldPassword);
    const queries: Array<{ sql: string; params?: unknown[] }> = [];
    let mailSent = 0;

    const fakeDb = {
      query: async (sql: string, params?: unknown[]) => {
        queries.push({ sql, params });
        if (sql.includes('SELECT email, full_name, password_hash')) {
          return {
            rows: [
              {
                email: `${role}@studio.example.id`,
                full_name: `Akun ${role}`,
                password_hash: storedHash,
                password_change_required: role === 'coach',
              },
            ],
            rowCount: 1,
          };
        }
        if (sql.includes('SELECT locked_until FROM auth_login_attempts')) {
          return { rows: [], rowCount: 0 };
        }
        if (sql.includes('FROM studio WHERE id = 1')) {
          return { rows: [{ name: 'Tirta Rasa Wellness', timezone: 'Asia/Makassar' }], rowCount: 1 };
        }
        return { rows: [], rowCount: 1 };
      },
      transaction: async <T>(fn: (client: { query: typeof fakeDb.query }) => Promise<T>) => fn(fakeDb),
    } as unknown as Db;

    const mail = new MailService();
    mail.setAdapter({
      provider: 'console',
      send: async (msg) => {
        mailSent++;
        assert.equal(msg.tag, 'password_changed');
        assert.equal(msg.to, `${role}@studio.example.id`);
        assert.equal(msg.text.includes(newPassword), false);
        return { delivered: true, provider: 'console' };
      },
    });

    const service = new AuthService(fakeDb, new AuditService(fakeDb), mail);
    const req = makeAuthReq(role);
    const res = await service.changePassword(req, { currentPassword: oldPassword, newPassword });

    await new Promise((resolve) => setTimeout(resolve, 15));

    assert.deepEqual(res, { changed: true });
    assert.equal(req.sessionID, 'sid-rotated');
    assert.equal(mailSent, 1);
    assert.ok(queries.some((q) => q.sql.includes('password_change_required = false')));
    assert.ok(queries.some((q) => q.sql.includes('UPDATE password_reset_tokens SET used_at = now()')));
    assert.ok(queries.some((q) => q.sql.includes('DELETE FROM "session" WHERE sess->>\'userId\' = $1 AND sid <> $2')));
    const auditInsert = queries.find((q) => q.sql.includes('INSERT INTO audit_logs'));
    assert.ok(auditInsert);
    assert.equal(JSON.stringify(auditInsert.params).includes(oldPassword), false);
    assert.equal(JSON.stringify(auditInsert.params).includes(newPassword), false);
  });
}

test('AuthService.changePassword menolak sandi sama, mencatat kegagalan & lockout, dan tetap sukses jika email gagal', async () => {
  const oldPassword = 'SandiLamaStudio123!';
  const newPassword = 'SandiBaruStudio987!';
  const storedHash = await hashPassword(oldPassword);
  let lockedUntil: Date | null = null;
  let failureRecorded = false;

  const fakeDb = {
    query: async (sql: string) => {
      if (sql.includes('SELECT email, full_name, password_hash')) {
        return {
          rows: [
            {
              email: 'admin@studio.example.id',
              full_name: 'Admin Studio',
              password_hash: storedHash,
              password_change_required: false,
            },
          ],
          rowCount: 1,
        };
      }
      if (sql.includes('SELECT locked_until FROM auth_login_attempts')) {
        return { rows: lockedUntil ? [{ locked_until: lockedUntil }] : [], rowCount: lockedUntil ? 1 : 0 };
      }
      if (sql.includes('INSERT INTO auth_login_attempts')) {
        failureRecorded = true;
        return { rows: [{ failed_count: 5, locked_until: new Date(Date.now() + 60_000) }], rowCount: 1 };
      }
      if (sql.includes('FROM studio WHERE id = 1')) {
        return { rows: [{ name: 'Tirta Rasa', timezone: 'Asia/Makassar' }], rowCount: 1 };
      }
      return { rows: [], rowCount: 1 };
    },
    transaction: async <T>(fn: (client: { query: typeof fakeDb.query }) => Promise<T>) => fn(fakeDb),
  } as unknown as Db;

  const failingMail = new MailService();
  failingMail.setAdapter({
    provider: 'smtp',
    send: async () => {
      throw new Error('SMTP down');
    },
  });

  const service = new AuthService(fakeDb, new AuditService(fakeDb), failingMail);
  const req = makeAuthReq('admin');

  await assert.rejects(
    service.changePassword(req, { currentPassword: oldPassword, newPassword: oldPassword }),
    /harus berbeda/,
  );

  await assert.rejects(
    service.changePassword(req, { currentPassword: 'SalahPassword123!', newPassword }),
    /Kata sandi saat ini salah/,
  );
  assert.equal(failureRecorded, true);

  lockedUntil = new Date(Date.now() + 5 * 60_000);
  await assert.rejects(
    service.changePassword(req, { currentPassword: oldPassword, newPassword }),
    /Terlalu banyak percobaan gagal/,
  );

  // Buka kunci: pengiriman email yang melempar error tidak boleh menggagalkan ganti sandi
  lockedUntil = null;
  const ok = await service.changePassword(req, { currentPassword: oldPassword, newPassword });
  assert.deepEqual(ok, { changed: true });
});
