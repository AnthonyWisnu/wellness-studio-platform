import 'reflect-metadata';
import assert from 'node:assert/strict';
import test from 'node:test';
import { randomBytes, randomUUID } from 'node:crypto';
import { AttendanceService } from '../src/attendance/services/attendance.service';
import { AuditService } from '../src/shared/audit.service';
import { encryptHealth } from '../src/health/health-crypto';
import type { Db } from '../src/shared/db';

test('AttendanceService.participants mengembalikan lockerCode, memakai jendela kesehatan 60 menit pra-kelas, dan mencatat audit', async () => {
  const prevKeyId = process.env.HEALTH_DATA_KEY_ID;
  const prevKeys = process.env.HEALTH_DATA_KEYS;
  process.env.HEALTH_DATA_KEY_ID = 'test-v1';
  process.env.HEALTH_DATA_KEYS = JSON.stringify({ 'test-v1': randomBytes(32).toString('base64') });

  try {
    const coachId = randomUUID();
    const sessionId = randomUUID();
    const customerId = randomUUID();
    const encryptedNote = encryptHealth('Cedera lutut kiri ringan', customerId);
    const queries: string[] = [];

    const fakeDb = {
      query: async (sql: string) => {
        queries.push(sql);
        return { rows: [], rowCount: 1 };
      },
      transaction: async <T>(fn: (client: { query: (sql: string) => Promise<unknown> }) => Promise<T>) =>
        fn({
          query: async (sql: string) => {
            queries.push(sql);
            if (sql.includes('SELECT id,coach_id,status,starts_at,ends_at')) {
              return {
                rows: [
                  {
                    id: sessionId,
                    coach_id: coachId,
                    status: 'scheduled',
                    starts_at: new Date(Date.now() + 30 * 60_000),
                    ends_at: new Date(Date.now() + 90 * 60_000),
                  },
                ],
                rowCount: 1,
              };
            }
            if (sql.includes('lk.code AS "lockerCode"')) {
              return {
                rows: [
                  {
                    bookingId: randomUUID(),
                    customerId,
                    fullName: 'Ni Luh Ayu',
                    avatarUrl: null,
                    present: null,
                    recordedAt: null,
                    lobbyCheckedIn: true,
                    lockerCode: 'A-04',
                    healthNote: encryptedNote,
                    healthSource: 'snapshot',
                  },
                ],
                rowCount: 1,
              };
            }
            return { rows: [], rowCount: 1 };
          },
        }),
    } as unknown as Db;

    const service = new AttendanceService(fakeDb, new AuditService(fakeDb));
    const res = await service.participants(coachId, sessionId);

    assert.equal(res.participants.length, 1);
    assert.equal(res.participants[0].lockerCode, 'A-04');
    assert.equal(res.participants[0].lobbyCheckedIn, true);
    assert.equal(res.participants[0].healthNote, 'Cedera lutut kiri ringan');
    assert.ok(queries.some((q) => q.includes("interval '60 minutes'")));
    assert.ok(queries.some((q) => q.includes('INSERT INTO audit_logs')));
  } finally {
    if (prevKeyId === undefined) delete process.env.HEALTH_DATA_KEY_ID;
    else process.env.HEALTH_DATA_KEY_ID = prevKeyId;
    if (prevKeys === undefined) delete process.env.HEALTH_DATA_KEYS;
    else process.env.HEALTH_DATA_KEYS = prevKeys;
  }
});
