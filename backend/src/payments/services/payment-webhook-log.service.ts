import { Injectable } from '@nestjs/common';
import { Db } from '../../shared/db';

export type WebhookLogEntry = {
  orderId: string | null;
  transactionStatus: string | null;
  statusCode: string | null;
  grossAmount: string | null;
  signatureValid: boolean;
  outcome: string;
  httpStatus: number;
  correlationId?: string;
};

/** Mencatat setiap notifikasi webhook Midtrans (valid maupun invalid) ke tabel append-only payment_webhook_logs. */
@Injectable()
export class PaymentWebhookLogService {
  constructor(private readonly db: Db) {}

  async record(entry: WebhookLogEntry): Promise<void> {
    try {
      await this.db.query(
        `INSERT INTO payment_webhook_logs
          (order_id, transaction_status, status_code, gross_amount, signature_valid, outcome, http_status, correlation_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [
          entry.orderId,
          entry.transactionStatus,
          entry.statusCode,
          entry.grossAmount,
          entry.signatureValid,
          entry.outcome,
          entry.httpStatus,
          entry.correlationId ?? null,
        ],
      );
    } catch {
      // Kegagalan pencatatan log tidak boleh membatalkan validasi keamanan webhook.
    }
  }
}
