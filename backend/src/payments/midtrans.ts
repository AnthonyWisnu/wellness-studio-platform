import { createHash, timingSafeEqual } from 'node:crypto';
import { ServiceUnavailableException } from '@nestjs/common';

export type MidtransEnvironment = 'sandbox' | 'production';

const MIDTRANS_ENDPOINTS: Record<
  MidtransEnvironment,
  { snapUrl: string; statusBaseUrl: string; redirectHost: string }
> = {
  sandbox: {
    snapUrl: 'https://app.sandbox.midtrans.com/snap/v1/transactions',
    statusBaseUrl: 'https://api.sandbox.midtrans.com/v2',
    redirectHost: 'app.sandbox.midtrans.com',
  },
  production: {
    snapUrl: 'https://app.midtrans.com/snap/v1/transactions',
    statusBaseUrl: 'https://api.midtrans.com/v2',
    redirectHost: 'app.midtrans.com',
  },
};

export function resolveMidtransEnvironment(): MidtransEnvironment {
  const raw = process.env.MIDTRANS_ENV?.trim().toLowerCase();
  if (raw === 'production') return 'production';
  if (raw === 'sandbox') return 'sandbox';
  if (!raw && process.env.NODE_ENV !== 'production') return 'sandbox';
  throw new Error("MIDTRANS_ENV tidak valid; gunakan 'production' atau 'sandbox'");
}

export function isMidtransKeyValidForEnv(
  kind: 'server' | 'client' | 'signature',
  key: string,
  env: MidtransEnvironment,
): boolean {
  const normalized = key?.trim();
  if (!normalized || normalized.length > 128) return false;
  if (kind === 'signature') {
    if (env === 'production' && /^SB-/i.test(normalized)) return false;
    return /^(?:(SB-)?Mid-server-)?[A-Za-z0-9._~-]{12,128}$/.test(normalized);
  }
  if (env === 'production') {
    // Pada produksi, kunci Sandbox berawalan SB- wajib ditolak tegas.
    return kind === 'server'
      ? /^Mid-server-[A-Za-z0-9._~-]+$/.test(normalized)
      : /^Mid-client-[A-Za-z0-9._~-]+$/.test(normalized);
  }
  return kind === 'server'
    ? /^(SB-)?Mid-server-[A-Za-z0-9._~-]+$/.test(normalized)
    : /^(SB-)?Mid-client-[A-Za-z0-9._~-]+$/.test(normalized);
}

export type SnapTransaction = { token: string; redirect_url: string };
export type SnapCustomer = { email: string; name: string; itemName: string };
export type MidtransStatus = {
  order_id?: string;
  merchant_id?: string;
  gross_amount?: string;
  transaction_status?: string;
  fraud_status?: string;
  status_code?: string;
};
export type MidtransNotification = MidtransStatus & {
  order_id: string;
  status_code: string;
  gross_amount: string;
  signature_key: string;
};

export function parseMidtransNotification(raw: unknown): MidtransNotification | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const orderId = obj.order_id;
  const statusCode = obj.status_code;
  const grossAmount = obj.gross_amount;
  const signatureKey = obj.signature_key;
  const txStatus = obj.transaction_status;

  if (typeof orderId !== 'string' || !/^[a-zA-Z0-9._~-]{1,80}$/.test(orderId)) return null;
  if (typeof statusCode !== 'string' || !/^\d{1,10}$/.test(statusCode)) return null;
  if (typeof grossAmount !== 'string' || !/^\d+(?:\.\d{1,2})?$/.test(grossAmount)) return null;
  if (typeof signatureKey !== 'string' || !/^[a-fA-F0-9]{128}$/.test(signatureKey)) return null;
  if (txStatus !== undefined && (typeof txStatus !== 'string' || txStatus.length > 40)) return null;

  return {
    order_id: orderId,
    status_code: statusCode,
    gross_amount: grossAmount,
    signature_key: signatureKey,
    transaction_status: typeof txStatus === 'string' ? txStatus : undefined,
    merchant_id: typeof obj.merchant_id === 'string' ? obj.merchant_id : undefined,
    fraud_status: typeof obj.fraud_status === 'string' ? obj.fraud_status : undefined,
  };
}

export class MidtransClient {
  readonly environment: MidtransEnvironment;
  private readonly endpoints: (typeof MIDTRANS_ENDPOINTS)[MidtransEnvironment];
  private readonly webhookSecretKey: string;

  constructor(
    private readonly serverKey: string,
    environment: MidtransEnvironment = resolveMidtransEnvironment(),
    signatureKey?: string,
  ) {
    this.environment = environment;
    this.endpoints = MIDTRANS_ENDPOINTS[environment];
    if (!isMidtransKeyValidForEnv('server', serverKey, environment)) {
      throw new Error(
        environment === 'production'
          ? 'Server Key Midtrans Produksi tidak valid atau masih memakai kunci Sandbox'
          : 'Server Key Midtrans Sandbox tidak tersedia atau tidak valid',
      );
    }
    const cleanSig = signatureKey?.trim();
    if (cleanSig) {
      if (!isMidtransKeyValidForEnv('signature', cleanSig, environment)) {
        throw new Error(
          environment === 'production'
            ? 'Signature Secret Key Midtrans Produksi tidak valid atau masih memakai kunci Sandbox'
            : 'Signature Secret Key Midtrans Sandbox tidak valid',
        );
      }
      this.webhookSecretKey = cleanSig;
    } else {
      this.webhookSecretKey = serverKey;
    }
  }

  private authorization() {
    return `Basic ${Buffer.from(`${this.serverKey}:`).toString('base64')}`;
  }

  async createSnapTransaction(
    orderId: string,
    grossAmountIdr: number,
    expiryMinutes?: number,
    customer?: SnapCustomer,
    returnPath = '/dashboard',
  ): Promise<SnapTransaction> {
    if (!/^[a-zA-Z0-9._~-]{1,50}$/.test(orderId)) throw new Error('order_id Midtrans tidak valid');
    if (!Number.isSafeInteger(grossAmountIdr) || grossAmountIdr <= 0) {
      throw new Error('Nominal Midtrans tidak valid');
    }
    if (expiryMinutes !== undefined && (!Number.isInteger(expiryMinutes) || expiryMinutes < 1 || expiryMinutes > 10080)) {
      throw new Error('Durasi pembayaran tidak valid');
    }
    if (
      customer &&
      (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customer.email) || !customer.name.trim() || !customer.itemName.trim())
    ) {
      throw new Error('Data pelanggan Midtrans tidak valid');
    }
    const notificationUrl = process.env.MIDTRANS_NOTIFICATION_URL;
    if (notificationUrl) {
      const url = new URL(notificationUrl);
      if (url.protocol !== 'https:' || url.username || url.password || url.hash) {
        throw new Error('URL notifikasi Midtrans harus HTTPS tanpa kredensial atau fragmen');
      }
    }
    const jakartaNow =
      new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 19).replace('T', ' ') + ' +0700';
    const appBaseUrl = (process.env.PUBLIC_APP_URL || process.env.FRONTEND_ORIGIN || 'http://127.0.0.1:5173')
      .split(',')[0]
      .trim()
      .replace(/\/+$/, '');
    const parsedAppBase = new URL(appBaseUrl);
    if (this.environment === 'production' && parsedAppBase.protocol !== 'https:') {
      throw new Error('PUBLIC_APP_URL wajib menggunakan HTTPS pada lingkungan produksi');
    }
    if (!returnPath.startsWith('/') || returnPath.startsWith('//') || /[\r\n]/.test(returnPath)) {
      throw new Error('Jalur kembali pembayaran tidak valid');
    }
    const callback = (result: string) => {
      const target = new URL(returnPath, appBaseUrl);
      if (target.origin !== parsedAppBase.origin) throw new Error('Jalur kembali pembayaran tidak valid');
      target.searchParams.set('payment', result);
      target.searchParams.set('order_id', orderId);
      return target.href;
    };
    const response = await fetch(this.endpoints.snapUrl, {
      method: 'POST',
      headers: {
        Authorization: this.authorization(),
        Accept: 'application/json',
        'Content-Type': 'application/json',
        ...(notificationUrl ? { 'X-Override-Notification': notificationUrl } : {}),
      },
      body: JSON.stringify({
        transaction_details: { order_id: orderId, gross_amount: grossAmountIdr },
        ...(customer
          ? {
              customer_details: { email: customer.email, first_name: customer.name.trim().slice(0, 50) },
              item_details: [
                { id: orderId.slice(0, 50), price: grossAmountIdr, quantity: 1, name: customer.itemName.trim().slice(0, 50) },
              ],
            }
          : {}),
        ...(expiryMinutes === undefined
          ? {}
          : {
              expiry: { start_time: jakartaNow, duration: Math.max(expiryMinutes, 15), unit: 'minutes' },
              page_expiry: { duration: Math.max(expiryMinutes, 15), unit: 'minutes' },
            }),
        callbacks: {
          finish: callback('finish'),
          unfinish: callback('unfinish'),
          error: callback('error'),
        },
      }),
      signal: AbortSignal.timeout(15000),
    });
    if (response.status !== 201) {
      throw new ServiceUnavailableException(`Midtrans Snap menolak pembuatan transaksi (HTTP ${response.status})`);
    }
    const data = (await response.json()) as Partial<SnapTransaction>;
    if (!data.token || !data.redirect_url || new URL(data.redirect_url).hostname !== this.endpoints.redirectHost) {
      throw new Error('Respons Midtrans Snap tidak valid');
    }
    return { token: data.token, redirect_url: data.redirect_url };
  }

  async getTransactionStatus(orderId: string): Promise<MidtransStatus> {
    if (!/^[a-zA-Z0-9._~-]{1,50}$/.test(orderId)) throw new Error('order_id Midtrans tidak valid');
    const response = await fetch(`${this.endpoints.statusBaseUrl}/${encodeURIComponent(orderId)}/status`, {
      headers: { Authorization: this.authorization(), Accept: 'application/json' },
      signal: AbortSignal.timeout(15000),
    });
    // Snap dapat membuat token sebelum pelanggan memilih metode pembayaran.
    // Pada fase itu Status API mengembalikan HTTP 404 untuk order yang sama.
    if (response.status === 404) return { status_code: '404' };
    if (!response.ok) {
      throw new ServiceUnavailableException(`Pemeriksaan status Midtrans gagal (HTTP ${response.status})`);
    }
    return (await response.json()) as MidtransStatus;
  }

  async cancelPendingTransaction(orderId: string): Promise<MidtransStatus> {
    if (!/^[a-zA-Z0-9._~-]{1,50}$/.test(orderId)) throw new Error('order_id Midtrans tidak valid');
    const response = await fetch(`${this.endpoints.statusBaseUrl}/${encodeURIComponent(orderId)}/cancel`, {
      method: 'POST',
      headers: { Authorization: this.authorization(), Accept: 'application/json' },
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) {
      throw new ServiceUnavailableException(`Midtrans menolak pembatalan (HTTP ${response.status})`);
    }
    return (await response.json()) as MidtransStatus;
  }

  verifyNotificationSignature(notification: MidtransNotification): boolean {
    if (!/^[a-fA-F0-9]{128}$/.test(notification.signature_key ?? '')) return false;
    const expected = createHash('sha512')
      .update(`${notification.order_id}${notification.status_code}${notification.gross_amount}${this.webhookSecretKey}`)
      .digest();
    const actual = Buffer.from(notification.signature_key, 'hex');
    return expected.length === actual.length && timingSafeEqual(expected, actual);
  }
}
