import 'reflect-metadata';
import assert from 'node:assert/strict';
import test from 'node:test';
import { UnauthorizedException } from '@nestjs/common';
import { AuthController } from '../src/auth/controllers/auth.controller';
import { SessionGuard, validateSessionActor, type AuthRequest } from '../src/shared/security';
import type { Db } from '../src/shared/db';

test('GET /auth/session mengembalikan authenticated=false untuk tamu sementara SessionGuard tetap menolak /me dengan 401', async () => {
  const mockDb = {
    async query() {
      throw new Error('Tidak seharusnya query DB ketika session.userId kosong');
    },
  } as unknown as Db;

  const controller = new AuthController(mockDb);
  const guestReq = { session: {} } as unknown as AuthRequest;
  const sessionRes = await controller.session(guestReq);
  assert.deepEqual(sessionRes, {
    authenticated: false,
    mustChangePassword: false,
    user: null,
  });

  const guard = new SessionGuard(mockDb);
  await assert.rejects(
    () =>
      guard.canActivate({
        switchToHttp: () => ({ getRequest: () => guestReq }),
      } as never),
    (err: unknown) => err instanceof UnauthorizedException,
  );

  const actorCheck = await validateSessionActor(mockDb, guestReq);
  assert.deepEqual(actorCheck, { status: 'none' });
});
