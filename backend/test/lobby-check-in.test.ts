import assert from 'node:assert/strict';
import test from 'node:test';
import { ConflictException } from '@nestjs/common';
import {
  assertLobbyCheckInWindowOpen,
  checkInAtLobby,
  LOBBY_CHECK_IN_EARLY_MINUTES,
} from '../src/attendance/lobby-check-in';
import { EventsAdminService } from '../src/events/services/events-admin.service';
import { AuditService } from '../src/shared/audit.service';
import type { EventCheckoutService } from '../src/events/event-checkout.service';
import type { Db } from '../src/shared/db';

test('F-001: check-in lobi ditolak sebelum 60 menit atau sesudah kelas berakhir, dan diterima tepat di jendela kedatangan', () => {
  const startsAt = new Date('2026-11-23T01:00:00.000Z'); // 09:00 WITA
  const endsAt = new Date('2026-11-23T02:00:00.000Z'); // 10:00 WITA

  // 35 jam sebelum mulai -> wajib ditolak
  assert.throws(
    () =>
      assertLobbyCheckInWindowOpen(
        startsAt,
        endsAt,
        'Asia/Makassar',
        new Date('2026-11-21T14:00:00.000Z'),
      ),
    (err: unknown) => err instanceof ConflictException && /60 menit sebelum kelas/.test(err.message),
  );

  // 61 menit sebelum mulai -> masih ditolak
  assert.throws(
    () =>
      assertLobbyCheckInWindowOpen(
        startsAt,
        endsAt,
        'Asia/Makassar',
        new Date(startsAt.getTime() - (LOBBY_CHECK_IN_EARLY_MINUTES + 1) * 60_000),
      ),
    ConflictException,
  );

  // Tepat 60 menit sebelum mulai & saat kelas berlangsung -> diterima
  assert.doesNotThrow(() =>
    assertLobbyCheckInWindowOpen(
      startsAt,
      endsAt,
      'Asia/Makassar',
      new Date(startsAt.getTime() - LOBBY_CHECK_IN_EARLY_MINUTES * 60_000),
    ),
  );
  assert.doesNotThrow(() =>
    assertLobbyCheckInWindowOpen(startsAt, endsAt, 'Asia/Makassar', new Date(startsAt.getTime() + 10 * 60_000)),
  );

  // 1 menit setelah kelas selesai -> ditolak
  assert.throws(
    () => assertLobbyCheckInWindowOpen(startsAt, endsAt, 'Asia/Makassar', new Date(endsAt.getTime() + 60_000)),
    (err: unknown) => err instanceof ConflictException && /berakhir/.test(err.message),
  );
});

test('F-001: checkInAtLobby menolak check-in terlalu dini sebelum INSERT dan tetap idempoten bila sudah tercatat', async () => {
  const insertedCalls: string[] = [];
  const futureStart = new Date(Date.now() + 5 * 60 * 60_000);
  const futureEnd = new Date(futureStart.getTime() + 60 * 60_000);

  const buildDb = (alreadyCheckedIn: boolean): Db =>
    ({
      transaction: async (fn: (client: unknown) => Promise<unknown>) =>
        fn({
          query: async (sql: string) => {
            if (sql.includes('FROM bookings b')) {
              return {
                rows: [
                  {
                    id: 'booking-uuid-1',
                    bookingCode: 'WEL-TEST',
                    sessionId: 'session-uuid-1',
                    customerId: 'cust-uuid-1',
                    status: 'confirmed',
                    sessionStatus: 'scheduled',
                    customerName: 'Ayu Lestari',
                    avatarUrl: null,
                    classTitle: 'Pilates Foundation',
                    startsAt: futureStart,
                    endsAt: futureEnd,
                    timezone: 'Asia/Makassar',
                  },
                ],
              };
            }
            if (sql.includes('SELECT checked_at FROM lobby_check_ins')) {
              return { rows: alreadyCheckedIn ? [{ checked_at: new Date() }] : [] };
            }
            if (sql.includes('INSERT INTO lobby_check_ins')) {
              insertedCalls.push(sql);
              return { rows: [{ checked_at: new Date() }] };
            }
            if (sql.includes('FROM locker_assignments')) {
              return { rows: [] };
            }
            return { rows: [] };
          },
        }),
    }) as unknown as Db;

  await assert.rejects(() => checkInAtLobby(buildDb(false), 'staff-1', 'WEL-TEST'), ConflictException);
  assert.equal(insertedCalls.length, 0);

  const dup = await checkInAtLobby(buildDb(true), 'staff-1', 'WEL-TEST');
  assert.equal(dup.alreadyCheckedIn, true);
  assert.equal(dup.success, true);
});

test('EventsAdminService.checkIn menolak check-in event sebelum waktunya / draft dan menerima dalam jendela buka', async () => {
  const now = Date.now();
  const buildEventsService = (opts: {
    eventStatus?: string;
    regStatus?: string;
    startsAt: Date;
    endsAt: Date;
    onUpdate?: () => void;
  }) => {
    const db = {
      transaction: async (fn: (client: unknown) => Promise<unknown>) =>
        fn({
          query: async (sql: string) => {
            if (sql.includes('FROM event_registrations r')) {
              return {
                rows: [
                  {
                    id: 'reg-1',
                    ticketCode: 'WEL-EVT-1234',
                    guestName: 'Ayu Lestari',
                    status: opts.regStatus ?? 'registered',
                    attendedAt: null,
                    eventStatus: opts.eventStatus ?? 'published',
                    eventDeletedAt: null,
                    startsAt: opts.startsAt,
                    endsAt: opts.endsAt,
                    timezone: 'Asia/Makassar',
                  },
                ],
              };
            }
            if (sql.includes('UPDATE event_registrations')) {
              opts.onUpdate?.();
              return {
                rows: [{ id: 'reg-1', ticketCode: 'WEL-EVT-1234', guestName: 'Ayu Lestari', status: 'attended' }],
              };
            }
            return { rows: [] };
          },
        }),
    } as unknown as Db;
    return new EventsAdminService(db, {} as EventCheckoutService, new AuditService(db));
  };

  let mutCount = 0;
  const tooEarly = buildEventsService({
    startsAt: new Date(now + 4 * 60 * 60_000),
    endsAt: new Date(now + 6 * 60 * 60_000),
    onUpdate: () => mutCount++,
  });
  await assert.rejects(() => tooEarly.checkIn('WEL-EVT-1234'), ConflictException);
  assert.equal(mutCount, 0);

  const draftEvt = buildEventsService({
    eventStatus: 'draft',
    startsAt: new Date(now + 10 * 60_000),
    endsAt: new Date(now + 90 * 60_000),
    onUpdate: () => mutCount++,
  });
  await assert.rejects(() => draftEvt.checkIn('WEL-EVT-1234'), ConflictException);
  assert.equal(mutCount, 0);

  const openEvt = buildEventsService({
    startsAt: new Date(now + 30 * 60_000),
    endsAt: new Date(now + 90 * 60_000),
    onUpdate: () => mutCount++,
  });
  const ok = await openEvt.checkIn('WEL-EVT-1234');
  assert.equal(ok.status, 'attended');
  assert.equal(mutCount, 1);
});
