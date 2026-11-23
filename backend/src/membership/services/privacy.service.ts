import { BadRequestException, ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import type { Response } from 'express';
import { Db } from '../../shared/db';
import { AuditService } from '../../shared/audit.service';
import { type Actor, type AuthRequest, verifyPassword } from '../../shared/security';
import { decryptHealth } from '../../health/health-crypto';
import { decryptPayoutAccount, maskAccountNumber } from '../../finance/payout-crypto';
import { deleteMediaFile } from '../../shared/media-storage';
import { readActiveConsentVersions } from '../../legal/legal.service';
import { isHardenedRuntimeEnv } from '../../shared/utils/crypto-key-policy';
import { readPolicyHealthRetentionDays } from '../../shared/studio-settings.service';
import type { DeleteAccountDto } from '../dto/privacy.dto';

@Injectable()
export class PrivacyService {
  constructor(
    private readonly db: Db,
    private readonly audit: AuditService,
  ) {}

  async exportCustomerData(actor: Actor, req: AuthRequest) {
    const [
      userRes,
      consentsRes,
      healthRes,
      membershipsRes,
      bookingsRes,
      eventsRes,
      walletRes,
      entriesRes,
      withdrawalsRes,
      paymentsRes,
    ] = await Promise.all([
      this.db.query<{ id: string; email: string; fullName: string; role: string; createdAt: Date; hasAvatar: boolean }>(
        `SELECT id, email, full_name AS "fullName", role, created_at AS "createdAt",
                (avatar_media_id IS NOT NULL) AS "hasAvatar"
         FROM app_users WHERE id = $1`,
        [actor.id],
      ),
      this.db.query<{ documentType: string; documentVersion: string; acceptedAt: Date }>(
        `SELECT document_type AS "documentType", document_version AS "documentVersion", accepted_at AS "acceptedAt"
         FROM user_consents WHERE user_id = $1 OR guest_email = $2 ORDER BY accepted_at DESC LIMIT 100`,
        [actor.id, actor.email],
      ),
      this.db.query<{ note: string; consentedAt: Date; consentVersion: string; updatedAt: Date }>(
        `SELECT note, consented_at AS "consentedAt", consent_version AS "consentVersion", updated_at AS "updatedAt"
         FROM health_profiles WHERE customer_id = $1`,
        [actor.id],
      ),
      this.db.query<{ startsOn: string; endsOn: string; createdAt: Date }>(
        `SELECT starts_on::text AS "startsOn", ends_on::text AS "endsOn", created_at AS "createdAt"
         FROM memberships WHERE customer_id = $1 ORDER BY starts_on DESC LIMIT 100`,
        [actor.id],
      ),
      this.db.query<{
        bookingCode: string | null;
        status: string;
        source: string;
        priceIdr: number;
        localDate: string;
        classTitle: string;
        createdAt: Date;
        cancelledAt: Date | null;
      }>(
        `SELECT b.booking_code AS "bookingCode", b.status, b.source, b.price_idr AS "priceIdr",
                s.local_date::text AS "localDate", t.title AS "classTitle",
                b.created_at AS "createdAt", b.cancelled_at AS "cancelledAt"
         FROM bookings b
         JOIN class_sessions s ON s.id = b.session_id
         JOIN class_types t ON t.id = s.class_type_id
         WHERE b.customer_id = $1 ORDER BY b.created_at DESC LIMIT 200`,
        [actor.id],
      ),
      this.db.query<{ ticketCode: string; eventTitle: string; activityTitle: string; status: string; createdAt: Date }>(
        `SELECT r.ticket_code AS "ticketCode", e.title AS "eventTitle", a.title AS "activityTitle",
                r.status, r.created_at AS "createdAt"
         FROM event_registrations r
         JOIN community_events e ON e.id = r.event_id
         JOIN event_activities a ON a.id = r.activity_id
         WHERE r.customer_id = $1 ORDER BY r.created_at DESC LIMIT 100`,
        [actor.id],
      ),
      this.db.query<{ balanceIdr: string }>(
        'SELECT balance_idr AS "balanceIdr" FROM wallet_accounts WHERE customer_id = $1',
        [actor.id],
      ),
      this.db.query<{ amountIdr: string; balanceAfterIdr: string; kind: string; reference: string; createdAt: Date }>(
        `SELECT amount_idr AS "amountIdr", balance_after_idr AS "balanceAfterIdr", kind, reference, created_at AS "createdAt"
         FROM wallet_entries WHERE customer_id = $1 ORDER BY id DESC LIMIT 200`,
        [actor.id],
      ),
      this.db.query<{
        amountIdr: number;
        destinationType: string;
        providerCode: string;
        accountNumber: string;
        accountNumberLast4: string | null;
        accountName: string;
        status: string;
        createdAt: Date;
      }>(
        `SELECT amount_idr AS "amountIdr", destination_type AS "destinationType", provider_code AS "providerCode",
                account_number AS "accountNumber", account_number_last4 AS "accountNumberLast4",
                account_name AS "accountName", status, created_at AS "createdAt"
         FROM wallet_withdrawals WHERE customer_id = $1 ORDER BY created_at DESC LIMIT 100`,
        [actor.id],
      ),
      this.db.query<{ orderId: string; grossAmountIdr: number; status: string; createdAt: Date }>(
        `SELECT p.order_id AS "orderId", p.gross_amount_idr AS "grossAmountIdr", p.status, p.created_at AS "createdAt"
         FROM payment_transactions p
         LEFT JOIN bookings b ON b.id = p.booking_id
         LEFT JOIN package_purchases pp ON pp.id = p.package_purchase_id
         LEFT JOIN event_registrations er ON er.id = p.event_registration_id
         WHERE COALESCE(b.customer_id, pp.customer_id, er.customer_id) = $1
         ORDER BY p.created_at DESC LIMIT 200`,
        [actor.id],
      ),
    ]);

    let healthProfile: { note: string; consentedAt: Date; consentVersion: string; updatedAt: Date } | null = null;
    if (healthRes.rows[0]) {
      try {
        healthProfile = { ...healthRes.rows[0], note: decryptHealth(healthRes.rows[0].note, actor.id) };
      } catch {
        healthProfile = null;
      }
    }

    const withdrawals = withdrawalsRes.rows.map(({ accountNumber, accountNumberLast4, ...rest }) => {
      let masked = '******';
      if (accountNumberLast4) masked = maskAccountNumber(accountNumberLast4);
      else {
        try {
          masked = maskAccountNumber(decryptPayoutAccount(accountNumber, actor.id));
        } catch {
          masked = '******';
        }
      }
      return { ...rest, accountNumber: masked };
    });

    await this.audit.record({
      actorId: actor.id,
      targetUserId: actor.id,
      action: 'privacy_data_export',
      resourceType: 'app_user',
      resourceId: actor.id,
      req,
    });

    const [legalDocumentVersions, healthSnapshotRetentionDays] = await Promise.all([
      readActiveConsentVersions(this.db),
      readPolicyHealthRetentionDays(this.db),
    ]);

    return {
      exportedAt: new Date().toISOString(),
      legalDocumentVersions,
      retentionPolicy: {
        healthSnapshotRetentionDays,
        financialRecordsNote:
          'Catatan transaksi keuangan dan audit dipertahankan terpisah sesuai ketentuan akuntansi dan perpajakan yang berlaku.',
      },
      profile: userRes.rows[0] ?? null,
      consents: consentsRes.rows,
      healthProfile,
      memberships: membershipsRes.rows,
      bookings: bookingsRes.rows,
      eventRegistrations: eventsRes.rows,
      wallet: {
        balanceIdr: Number(walletRes.rows[0]?.balanceIdr ?? 0),
        entries: entriesRes.rows.map((e) => ({
          ...e,
          amountIdr: Number(e.amountIdr),
          balanceAfterIdr: Number(e.balanceAfterIdr),
        })),
      },
      withdrawals,
      payments: paymentsRes.rows,
    };
  }

  async deleteCustomerAccount(actor: Actor, body: DeleteAccountDto, req: AuthRequest, res: Response) {
    let avatarStoragePath: string | null = null;
    await this.db.transaction(async (client) => {
      const userRes = await client.query<{
        id: string;
        email: string;
        password_hash: string;
        avatar_media_id: string | null;
      }>(
        'SELECT id, email, password_hash, avatar_media_id FROM app_users WHERE id = $1 FOR UPDATE',
        [actor.id],
      );
      const user = userRes.rows[0];
      if (!user) throw new BadRequestException('Akun tidak ditemukan');
      if (!(await verifyPassword(body.password, user.password_hash))) {
        throw new UnauthorizedException('Kata sandi saat ini salah');
      }

      const [activeBookings, pendingPackages, pendingWithdrawals, wallet, activeEvents] = await Promise.all([
        client.query(
          `SELECT 1 FROM bookings b JOIN class_sessions s ON s.id = b.session_id
           WHERE b.customer_id = $1 AND (b.status = 'pending_payment' OR (b.status = 'confirmed' AND s.ends_at > now()))
           LIMIT 1`,
          [actor.id],
        ),
        client.query("SELECT 1 FROM package_purchases WHERE customer_id = $1 AND status = 'pending_payment' LIMIT 1", [
          actor.id,
        ]),
        client.query("SELECT 1 FROM wallet_withdrawals WHERE customer_id = $1 AND status = 'pending' LIMIT 1", [actor.id]),
        client.query<{ balance_idr: string }>(
          'SELECT balance_idr FROM wallet_accounts WHERE customer_id = $1 FOR UPDATE',
          [actor.id],
        ),
        client.query(
          `SELECT 1 FROM event_registrations r JOIN community_events e ON e.id = r.event_id CROSS JOIN studio st
           WHERE st.id = 1 AND r.customer_id = $1 AND r.status IN ('registered', 'pending_payment')
             AND e.end_date >= (now() AT TIME ZONE st.timezone)::date LIMIT 1`,
          [actor.id],
        ),
      ]);

      if (activeBookings.rowCount) {
        throw new ConflictException(
          'Akun tidak dapat dihapus karena masih terdapat pemesanan kelas yang sedang berlangsung, mendatang, atau menunggu pembayaran.',
        );
      }
      if (pendingPackages.rowCount) {
        throw new ConflictException(
          'Akun tidak dapat dihapus karena masih terdapat pembelian paket membership yang menunggu pembayaran.',
        );
      }
      if (pendingWithdrawals.rowCount) {
        throw new ConflictException(
          'Akun tidak dapat dihapus karena masih terdapat permohonan penarikan dana yang menunggu verifikasi.',
        );
      }
      if (Number(wallet.rows[0]?.balance_idr ?? 0) > 0) {
        throw new ConflictException(
          'Akun masih memiliki saldo dompet. Silakan cairkan atau gunakan sisa saldo sebelum menghapus akun.',
        );
      }
      if (activeEvents.rowCount) {
        throw new ConflictException(
          'Akun tidak dapat dihapus karena masih terdapat pendaftaran kegiatan komunitas yang belum selesai.',
        );
      }

      await client.query('DELETE FROM health_snapshots WHERE customer_id = $1', [actor.id]);
      await client.query('DELETE FROM health_profile_revisions WHERE customer_id = $1', [actor.id]);
      await client.query('DELETE FROM health_profiles WHERE customer_id = $1', [actor.id]);
      await client.query('UPDATE locker_assignments SET released_at = now() WHERE customer_id = $1 AND released_at IS NULL', [
        actor.id,
      ]);

      if (user.avatar_media_id) {
        const media = await client.query<{ storage_path: string }>(
          "SELECT storage_path FROM media_assets WHERE id = $1 AND purpose = 'avatar'",
          [user.avatar_media_id],
        );
        avatarStoragePath = media.rows[0]?.storage_path ?? null;
        await client.query('UPDATE app_users SET avatar_media_id = NULL WHERE id = $1', [actor.id]);
        await client.query("DELETE FROM media_assets WHERE id = $1 AND purpose = 'avatar'", [user.avatar_media_id]);
      }

      const anonEmail = `deleted-${actor.id}@anonymized.local`;
      await client.query(
        `UPDATE event_registrations
         SET guest_name = 'Peserta Dihapus', guest_email = $2, guest_phone = ''
         WHERE customer_id = $1 OR (customer_id IS NULL AND lower(guest_email) = lower($3))`,
        [actor.id, anonEmail, user.email],
      );
      await client.query(
        `UPDATE wallet_withdrawals
         SET account_name = 'Akun Dihapus', account_number = 'ANONYMIZED', account_number_last4 = NULL
         WHERE customer_id = $1`,
        [actor.id],
      );
      await client.query('DELETE FROM password_reset_tokens WHERE user_id = $1', [actor.id]);
      await client.query('DELETE FROM auth_login_attempts WHERE email = $1', [user.email]);
      await client.query(
        `UPDATE app_users
         SET email = $2, full_name = 'Akun Dihapus', password_hash = 'disabled$anonymized',
             disabled_at = now(), anonymized_at = now(), updated_at = now()
         WHERE id = $1`,
        [actor.id, anonEmail],
      );
      await client.query(`DELETE FROM "session" WHERE sess->>'userId' = $1`, [actor.id]);
      await this.audit.record(
        {
          actorId: actor.id,
          targetUserId: actor.id,
          action: 'privacy_account_deleted',
          reason: 'Permintaan penghapusan dan anonimisasi akun oleh subjek data (UU PDP)',
          resourceType: 'app_user',
          resourceId: actor.id,
          req,
        },
        client,
      );
    });

    if (avatarStoragePath) await deleteMediaFile(avatarStoragePath).catch(() => undefined);
    await new Promise<void>((resolve) => req.session.destroy(() => resolve()));
    res.clearCookie('wellness.sid', {
      httpOnly: true,
      sameSite: 'lax',
      secure: isHardenedRuntimeEnv(process.env.NODE_ENV),
      path: '/',
    });
    return { deleted: true, anonymized: true };
  }
}
