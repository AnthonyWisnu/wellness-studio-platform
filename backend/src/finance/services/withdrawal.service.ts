import { randomUUID } from 'node:crypto';
import { BadRequestException, ConflictException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { Db } from '../../shared/db';
import { readPolicyMinWithdrawalIdr } from '../../shared/studio-settings.service';
import { AuditService } from '../../shared/audit.service';
import { escapeLike, normalizeIdempotencyKey } from '../../shared/validators/input-helpers';
import type { Actor, AuthRequest } from '../../shared/security';
import {
  deleteMediaFile,
  detectRasterImage,
  maxBytes,
  readMediaFile,
  writeMediaFile,
  type Upload,
} from '../../shared/media-storage';
import { decryptPayoutAccount, encryptPayoutAccount, extractLast4, maskAccountNumber } from '../payout-crypto';
import type {
  CompleteWithdrawalDto,
  CreateWithdrawalDto,
  RejectWithdrawalDto,
  WithdrawalFilterDto,
} from '../dto/withdrawal.dto';

@Injectable()
export class WithdrawalService {
  private readonly audit: AuditService;

  constructor(
    private readonly db: Db,
    @Optional() audit?: AuditService,
  ) {
    this.audit = audit ?? new AuditService(db);
  }

  async requestWithdrawal(
    actor: Actor,
    body: CreateWithdrawalDto,
    idempotencyKey: string | undefined,
    req: AuthRequest,
  ) {
    const key = normalizeIdempotencyKey(idempotencyKey);
    const cleanAccount = body.accountNumber.trim();
    const cleanName = body.accountName.trim();
    const cleanProvider = body.providerCode.toUpperCase().trim();
    const encryptedAccount = encryptPayoutAccount(cleanAccount, actor.id);
    const last4 = extractLast4(cleanAccount);

    return this.db.transaction(async (client) => {
      await client.query('SELECT id FROM app_users WHERE id=$1 FOR NO KEY UPDATE', [actor.id]);

      const prior = await client.query<{
        id: string;
        amount_idr: number;
        destination_type: string;
        provider_code: string;
        account_number_last4: string | null;
        account_name: string;
        status: string;
      }>(
        `SELECT id, amount_idr, destination_type, provider_code, account_number_last4, account_name, status
         FROM wallet_withdrawals
         WHERE customer_id=$1 AND idempotency_key=$2`,
        [actor.id, key],
      );
      if (prior.rows[0]) {
        const existing = prior.rows[0];
        if (
          existing.amount_idr !== body.amountIdr ||
          existing.destination_type !== body.destinationType ||
          existing.provider_code !== cleanProvider
        ) {
          throw new ConflictException('Idempotency-Key sudah digunakan untuk pengajuan penarikan yang berbeda');
        }
        return {
          id: existing.id,
          amountIdr: existing.amount_idr,
          destinationType: existing.destination_type,
          providerCode: existing.provider_code,
          accountNumber: maskAccountNumber(existing.account_number_last4 ?? last4),
          accountName: existing.account_name,
          status: existing.status,
        };
      }

      const minWithdrawalIdr = await readPolicyMinWithdrawalIdr(client);
      if (body.amountIdr < minWithdrawalIdr) {
        throw new BadRequestException(
          `Nominal penarikan minimal Rp ${minWithdrawalIdr.toLocaleString('id-ID')}.`,
        );
      }

      const wallet = await client.query<{ balance_idr: string }>(
        'SELECT balance_idr FROM wallet_accounts WHERE customer_id=$1 FOR UPDATE',
        [actor.id],
      );
      const currentBalance = Number(wallet.rows[0]?.balance_idr ?? 0);
      if (currentBalance < body.amountIdr) {
        throw new BadRequestException('Saldo tidak mencukupi untuk penarikan ini');
      }

      const pendingCheck = await client.query(
        "SELECT 1 FROM wallet_withdrawals WHERE customer_id=$1 AND status='pending'",
        [actor.id],
      );
      if (pendingCheck.rowCount && pendingCheck.rowCount > 0) {
        throw new BadRequestException('Anda memiliki permohonan penarikan dana yang masih menunggu verifikasi');
      }

      const withdrawal = await client.query<{ id: string }>(
        `INSERT INTO wallet_withdrawals
         (customer_id, amount_idr, destination_type, provider_code, account_number, account_number_last4, account_name, status, idempotency_key)
         VALUES ($1, $2, $3, $4, $5, $6, $7, 'pending', $8)
         RETURNING id`,
        [
          actor.id,
          body.amountIdr,
          body.destinationType,
          cleanProvider,
          encryptedAccount,
          last4,
          cleanName,
          key,
        ],
      );

      const withdrawalId = withdrawal.rows[0].id;
      const newBalance = currentBalance - body.amountIdr;
      await client.query('UPDATE wallet_accounts SET balance_idr=$1, updated_at=now() WHERE customer_id=$2', [
        newBalance,
        actor.id,
      ]);
      await client.query(
        `INSERT INTO wallet_entries (customer_id, amount_idr, balance_after_idr, kind, reference)
         VALUES ($1, $2, $3, 'payout_withdrawal', $4)`,
        [actor.id, -body.amountIdr, newBalance, `withdrawal:${withdrawalId}`],
      );

      await this.audit.record(
        {
          actorId: actor.id,
          targetUserId: actor.id,
          action: 'request_withdrawal',
          resourceType: 'wallet_withdrawal',
          resourceId: withdrawalId,
          metadata: {
            amountIdr: body.amountIdr,
            destinationType: body.destinationType,
            providerCode: cleanProvider,
            accountLast4: last4,
          },
          req,
        },
        client,
      );

      return {
        id: withdrawalId,
        amountIdr: body.amountIdr,
        destinationType: body.destinationType,
        providerCode: cleanProvider,
        accountNumber: maskAccountNumber(last4),
        accountName: cleanName,
        status: 'pending',
      };
    });
  }

  async listCustomerWithdrawals(customerId: string) {
    const rows = await this.db.query<{
      id: string;
      amountIdr: number;
      destinationType: string;
      providerCode: string;
      accountNumber: string;
      accountNumberLast4: string | null;
      accountName: string;
      status: string;
      rejectedReason: string | null;
      transferRefNote: string | null;
      hasProof: boolean;
      proofUrl: string | null;
      createdAt: Date;
      updatedAt: Date;
    }>(
      `SELECT id, amount_idr AS "amountIdr", destination_type AS "destinationType",
              provider_code AS "providerCode", account_number AS "accountNumber",
              account_number_last4 AS "accountNumberLast4",
              account_name AS "accountName", status, rejected_reason AS "rejectedReason",
              transfer_ref_note AS "transferRefNote",
              (transfer_proof_media_id IS NOT NULL) AS "hasProof",
              CASE WHEN transfer_proof_media_id IS NOT NULL THEN '/api/v1/me/wallet/withdrawals/' || id || '/proof' ELSE NULL END AS "proofUrl",
              created_at AS "createdAt",
              updated_at AS "updatedAt"
       FROM wallet_withdrawals
       WHERE customer_id=$1
       ORDER BY created_at DESC LIMIT 50`,
      [customerId],
    );
    return rows.rows.map(({ accountNumber, accountNumberLast4, ...rest }) => ({
      ...rest,
      accountNumber: maskAccountNumber(accountNumberLast4 || decryptPayoutAccount(accountNumber, customerId)),
    }));
  }

  async readProof(withdrawalId: string, customerId?: string) {
    const found = await this.db.query<{ storage_path: string; mime_type: string }>(
      customerId
        ? `SELECT m.storage_path, m.mime_type
           FROM wallet_withdrawals w
           JOIN media_assets m ON m.id = w.transfer_proof_media_id
           WHERE w.id = $1 AND w.customer_id = $2`
        : `SELECT m.storage_path, m.mime_type
           FROM wallet_withdrawals w
           JOIN media_assets m ON m.id = w.transfer_proof_media_id
           WHERE w.id = $1`,
      customerId ? [withdrawalId, customerId] : [withdrawalId],
    );
    if (!found.rows[0]) throw new NotFoundException('Bukti transfer tidak ditemukan');
    const bytes = await readMediaFile(found.rows[0].storage_path);
    return { mimeType: found.rows[0].mime_type, bytes };
  }

  async getWithdrawalSummary() {
    const res = await this.db.query<{
      pendingCount: number;
      pendingAmountIdr: string;
      completedCount: number;
      completedAmountIdr: string;
      rejectedCount: number;
      rejectedAmountIdr: string;
    }>(
      `SELECT
         COUNT(*) FILTER (WHERE status = 'pending')::int AS "pendingCount",
         COALESCE(SUM(amount_idr) FILTER (WHERE status = 'pending'), 0)::text AS "pendingAmountIdr",
         COUNT(*) FILTER (WHERE status = 'completed')::int AS "completedCount",
         COALESCE(SUM(amount_idr) FILTER (WHERE status = 'completed'), 0)::text AS "completedAmountIdr",
         COUNT(*) FILTER (WHERE status = 'rejected')::int AS "rejectedCount",
         COALESCE(SUM(amount_idr) FILTER (WHERE status = 'rejected'), 0)::text AS "rejectedAmountIdr"
       FROM wallet_withdrawals`,
    );
    const row = res.rows[0];
    return {
      pendingCount: Number(row?.pendingCount ?? 0),
      pendingAmountIdr: Number(row?.pendingAmountIdr ?? 0),
      completedCount: Number(row?.completedCount ?? 0),
      completedAmountIdr: Number(row?.completedAmountIdr ?? 0),
      rejectedCount: Number(row?.rejectedCount ?? 0),
      rejectedAmountIdr: Number(row?.rejectedAmountIdr ?? 0),
    };
  }

  async listAdminWithdrawals(caller: Actor, filter: WithdrawalFilterDto, req?: AuthRequest) {
    if (filter.from && filter.to && filter.from > filter.to) {
      throw new BadRequestException('Tanggal awal tidak boleh setelah tanggal akhir');
    }
    const canProcessPayouts =
      caller.role === 'superadmin' ||
      caller.role === 'finance' ||
      (caller.role === 'admin' && (caller.permissions ?? []).includes('finance_payouts'));
    const q = filter.q?.trim() ? escapeLike(filter.q.trim()) : null;
    const hasExtendedFilters = Boolean(q || filter.from || filter.to);

    const rows = await this.db.query<{
      id: string;
      customerId: string;
      customerName: string;
      customerEmail: string;
      amountIdr: number;
      destinationType: string;
      providerCode: string;
      accountNumber: string;
      accountNumberLast4: string | null;
      accountName: string;
      status: string;
      transferRefNote: string | null;
      rejectedReason: string | null;
      createdAt: Date;
      reviewedAt: Date | null;
      proofMediaId: string | null;
    }>(
      hasExtendedFilters
        ? `SELECT w.id, w.customer_id AS "customerId", u.full_name AS "customerName",
                  u.email AS "customerEmail", w.amount_idr AS "amountIdr",
                  w.destination_type AS "destinationType", w.provider_code AS "providerCode",
                  w.account_number AS "accountNumber", w.account_number_last4 AS "accountNumberLast4",
                  w.account_name AS "accountName",
                  w.status, w.transfer_ref_note AS "transferRefNote",
                  w.rejected_reason AS "rejectedReason", w.created_at AS "createdAt",
                  w.reviewed_at AS "reviewedAt",
                  m.id AS "proofMediaId"
           FROM wallet_withdrawals w
           JOIN app_users u ON u.id = w.customer_id
           LEFT JOIN media_assets m ON m.id = w.transfer_proof_media_id
           CROSS JOIN studio st
           WHERE st.id = 1
             AND ($1::text IS NULL OR w.status = $1)
             AND ($2::text IS NULL
               OR u.full_name ILIKE '%'||$2||'%' ESCAPE '\\'
               OR u.email::text ILIKE '%'||$2||'%' ESCAPE '\\'
               OR COALESCE(w.transfer_ref_note,'') ILIKE '%'||$2||'%' ESCAPE '\\')
             AND ($3::date IS NULL OR (w.created_at AT TIME ZONE st.timezone)::date >= $3::date)
             AND ($4::date IS NULL OR (w.created_at AT TIME ZONE st.timezone)::date <= $4::date)
           ORDER BY CASE WHEN w.status = 'pending' THEN 0 ELSE 1 END, w.created_at DESC
           LIMIT 100`
        : `SELECT w.id, w.customer_id AS "customerId", u.full_name AS "customerName",
                  u.email AS "customerEmail", w.amount_idr AS "amountIdr",
                  w.destination_type AS "destinationType", w.provider_code AS "providerCode",
                  w.account_number AS "accountNumber", w.account_number_last4 AS "accountNumberLast4",
                  w.account_name AS "accountName",
                  w.status, w.transfer_ref_note AS "transferRefNote",
                  w.rejected_reason AS "rejectedReason", w.created_at AS "createdAt",
                  w.reviewed_at AS "reviewedAt",
                  m.id AS "proofMediaId"
           FROM wallet_withdrawals w
           JOIN app_users u ON u.id = w.customer_id
           LEFT JOIN media_assets m ON m.id = w.transfer_proof_media_id
           WHERE ($1::text IS NULL OR w.status = $1)
           ORDER BY CASE WHEN w.status = 'pending' THEN 0 ELSE 1 END, w.created_at DESC
           LIMIT 100`,
      hasExtendedFilters
        ? [filter.status ?? null, q, filter.from ?? null, filter.to ?? null]
        : [filter.status ?? null],
    );

    const decryptedIds: string[] = [];
    const mapped = rows.rows.map(({ accountNumber, accountNumberLast4, proofMediaId, ...row }) => {
      const isAnonymized = accountNumber === 'ANONYMIZED';
      const shouldDecrypt = canProcessPayouts && row.status === 'pending' && !isAnonymized;
      if (shouldDecrypt) decryptedIds.push(row.id);
      const visibleAccount = isAnonymized
        ? 'Dianonimkan'
        : shouldDecrypt
          ? decryptPayoutAccount(accountNumber, row.customerId)
          : maskAccountNumber(accountNumberLast4 || decryptPayoutAccount(accountNumber, row.customerId));
      return {
        ...row,
        accountNumber: visibleAccount,
        proofMediaId: canProcessPayouts ? proofMediaId : null,
        proofUrl:
          canProcessPayouts && proofMediaId
            ? `/api/v1/admin/finance/withdrawals/${row.id}/proof`
            : null,
      };
    });

    if (decryptedIds.length > 0) {
      await this.audit.record({
        actorId: caller.id,
        action: 'view_payout_accounts',
        resourceType: 'wallet_withdrawal',
        metadata: {
          decryptedCount: decryptedIds.length,
          withdrawalIds: decryptedIds.slice(0, 50),
          statusFilter: filter.status ?? null,
        },
        req,
      });
    }

    return mapped;
  }

  async completeWithdrawal(
    reviewerId: string,
    id: string,
    body: CompleteWithdrawalDto,
    file: Upload | undefined,
    req: AuthRequest,
  ) {
    const refNote = body.transferRefNote?.trim() || null;
    if (!refNote && !file) {
      throw new BadRequestException('Harap sertakan nomor referensi transfer atau unggah bukti transfer.');
    }

    let mediaId: string | null = null;
    let storagePath: string | null = null;
    let originalFilename: string | null = null;
    let detectedMime: string | null = null;

    if (file) {
      if (file.size < 1 || file.size > maxBytes) {
        throw new BadRequestException('Berkas bukti transfer maksimal 5 MB');
      }
      const detected = detectRasterImage(file);
      if (!detected) {
        throw new BadRequestException('Hanya berkas gambar JPG, PNG, atau WebP yang valid sebagai bukti transfer');
      }
      mediaId = randomUUID();
      storagePath = `${mediaId}.${detected.extension}`;
      originalFilename = file.originalname.replace(/[\\/]/g, '_').slice(0, 255) || storagePath;
      detectedMime = detected.mime;
      await writeMediaFile(storagePath, file.buffer);
    }

    try {
      return await this.db.transaction(async (client) => {
        const probe = await client.query<{ status: string; customer_id: string }>(
          'SELECT status, customer_id FROM wallet_withdrawals WHERE id=$1 FOR UPDATE',
          [id],
        );
        if (!probe.rows[0]) throw new NotFoundException('Data penarikan dana tidak ditemukan');
        if (probe.rows[0].status !== 'pending') {
          throw new BadRequestException('Status penarikan sudah bukan pending');
        }

        if (mediaId && storagePath && detectedMime && originalFilename && file) {
          await client.query(
            `INSERT INTO media_assets (id, filename, mime_type, byte_size, storage_path, purpose, uploaded_by)
             VALUES ($1, $2, $3, $4, $5, 'withdrawal_proof', $6)`,
            [mediaId, originalFilename, detectedMime, file.size, storagePath, reviewerId],
          );
        }

        await client.query(
          `UPDATE wallet_withdrawals
           SET status='completed', transfer_proof_media_id=$1, transfer_ref_note=$2,
               reviewed_by=$3, reviewed_at=now(), updated_at=now()
           WHERE id=$4`,
          [mediaId, refNote, reviewerId, id],
        );

        await this.audit.record(
          {
            actorId: reviewerId,
            targetUserId: probe.rows[0].customer_id,
            action: 'complete_withdrawal',
            reason: refNote,
            resourceType: 'wallet_withdrawal',
            resourceId: id,
            metadata: { hasProof: Boolean(mediaId) },
            req,
          },
          client,
        );

        return { ok: true, status: 'completed' };
      });
    } catch (err) {
      if (storagePath) await deleteMediaFile(storagePath).catch(() => null);
      throw err;
    }
  }

  async rejectWithdrawal(reviewerId: string, id: string, body: RejectWithdrawalDto, req: AuthRequest) {
    return this.db.transaction(async (client) => {
      const target = await client.query<{ customer_id: string }>(
        'SELECT customer_id FROM wallet_withdrawals WHERE id=$1',
        [id],
      );
      if (!target.rows[0]) throw new NotFoundException('Data penarikan dana tidak ditemukan');
      await client.query('SELECT id FROM app_users WHERE id=$1 FOR NO KEY UPDATE', [target.rows[0].customer_id]);

      const probe = await client.query<{ status: string; customer_id: string; amount_idr: number }>(
        'SELECT status, customer_id, amount_idr FROM wallet_withdrawals WHERE id=$1 FOR UPDATE',
        [id],
      );
      if (!probe.rows[0]) throw new NotFoundException('Data penarikan dana tidak ditemukan');
      if (probe.rows[0].status !== 'pending') {
        throw new BadRequestException('Status penarikan sudah bukan pending');
      }

      const { customer_id: customerId, amount_idr: amountIdr } = probe.rows[0];
      const wallet = await client.query<{ balance_idr: string }>(
        'SELECT balance_idr FROM wallet_accounts WHERE customer_id=$1 FOR UPDATE',
        [customerId],
      );
      const restoredBalance = Number(wallet.rows[0]?.balance_idr ?? 0) + amountIdr;

      await client.query('UPDATE wallet_accounts SET balance_idr=$1, updated_at=now() WHERE customer_id=$2', [
        restoredBalance,
        customerId,
      ]);
      await client.query(
        `INSERT INTO wallet_entries (customer_id, amount_idr, balance_after_idr, kind, reference)
         VALUES ($1, $2, $3, 'payout_refund', $4)`,
        [customerId, amountIdr, restoredBalance, `withdrawal:${id}:reject`],
      );
      await client.query(
        `UPDATE wallet_withdrawals
         SET status='rejected', rejected_reason=$1, reviewed_by=$2, reviewed_at=now(), updated_at=now()
         WHERE id=$3`,
        [body.reason.trim(), reviewerId, id],
      );

      await this.audit.record(
        {
          actorId: reviewerId,
          targetUserId: customerId,
          action: 'reject_withdrawal',
          reason: body.reason.trim(),
          resourceType: 'wallet_withdrawal',
          resourceId: id,
          metadata: { amountIdr },
          req,
        },
        client,
      );

      return { ok: true, status: 'rejected' };
    });
  }
}
