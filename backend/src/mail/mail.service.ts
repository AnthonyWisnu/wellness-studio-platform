import { Injectable } from '@nestjs/common';
import { appLogger } from '../shared/logging/app-logger';
import type { EmailAdapter, EmailMessage, EmailSendResult, MailProviderName } from './mail.types';
import { ConsoleEmailAdapter, DisabledEmailAdapter } from './adapters/console.adapter';
import { ResendEmailAdapter } from './adapters/resend.adapter';
import { PostmarkEmailAdapter } from './adapters/postmark.adapter';
import { SmtpEmailAdapter } from './adapters/smtp.adapter';
import {
  buildBookingConfirmationEmail,
  buildPasswordChangedEmail,
  buildPasswordResetEmail,
  buildSessionCancelledEmail,
} from './mail.templates';

export function resolvePublicAppUrl(env: NodeJS.ProcessEnv = process.env): string {
  const raw = env.PUBLIC_APP_URL?.trim() || env.FRONTEND_ORIGIN?.split(',')[0]?.trim() || 'http://127.0.0.1:5173';
  return raw.replace(/\/+$/, '');
}

export function createEmailAdapter(env: NodeJS.ProcessEnv = process.env): EmailAdapter {
  const provider = (env.MAIL_PROVIDER?.trim().toLowerCase() || 'disabled') as MailProviderName;
  const from = env.MAIL_FROM?.trim() || 'Wellness Studio <no-reply@wellness.local>';
  const replyTo = env.MAIL_REPLY_TO?.trim() || undefined;

  if (provider === 'disabled') return new DisabledEmailAdapter();
  if (provider === 'console') return new ConsoleEmailAdapter();

  if (provider === 'resend') {
    const apiKey = env.MAIL_RESEND_API_KEY?.trim();
    if (!apiKey) throw new Error('MAIL_RESEND_API_KEY wajib diisi saat MAIL_PROVIDER=resend');
    return new ResendEmailAdapter(apiKey, from, replyTo);
  }

  if (provider === 'postmark') {
    const token = env.MAIL_POSTMARK_SERVER_TOKEN?.trim();
    if (!token) throw new Error('MAIL_POSTMARK_SERVER_TOKEN wajib diisi saat MAIL_PROVIDER=postmark');
    const stream = env.MAIL_POSTMARK_STREAM?.trim() || 'outbound';
    return new PostmarkEmailAdapter(token, from, replyTo, stream);
  }

  if (provider === 'smtp') {
    const host = env.SMTP_HOST?.trim();
    if (!host) throw new Error('SMTP_HOST wajib diisi saat MAIL_PROVIDER=smtp');
    const port = Number(env.SMTP_PORT?.trim() || '587');
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      throw new Error('SMTP_PORT harus berupa nomor port valid (1-65535)');
    }
    const secure = env.SMTP_SECURE?.trim().toLowerCase() === 'true' || port === 465;
    return new SmtpEmailAdapter({
      host,
      port,
      secure,
      user: env.SMTP_USER?.trim() || undefined,
      pass: env.SMTP_PASS?.trim() || undefined,
      from,
      defaultReplyTo: replyTo,
    });
  }

  throw new Error(
    `MAIL_PROVIDER '${provider}' tidak didukung; gunakan 'disabled', 'console', 'resend', 'postmark', atau 'smtp'`,
  );
}

@Injectable()
export class MailService {
  private adapter: EmailAdapter;

  constructor() {
    this.adapter = createEmailAdapter(process.env);
  }

  get provider(): MailProviderName {
    return this.adapter.provider;
  }

  /** Penggantian adapter untuk pengujian atau injeksi runtime terkontrol. */
  setAdapter(adapter: EmailAdapter): void {
    this.adapter = adapter;
  }

  async sendSafe(message: EmailMessage): Promise<EmailSendResult> {
    try {
      return await this.adapter.send(message);
    } catch (error) {
      appLogger.warn('MailService', 'Pengiriman email transaksional gagal; transaksi utama tetap berjalan', {
        provider: this.adapter.provider,
        tag: message.tag ?? null,
        toDomain: message.to.split('@')[1] ?? '',
        error,
      });
      return {
        delivered: false,
        provider: this.adapter.provider,
        skippedReason: 'provider_error',
      };
    }
  }

  async sendPasswordReset(input: {
    to: string;
    fullName: string;
    studioName: string;
    resetUrl: string;
    ttlMinutes: number;
  }): Promise<EmailSendResult> {
    const built = buildPasswordResetEmail(input);
    return this.sendSafe({
      to: input.to,
      subject: built.subject,
      text: built.text,
      html: built.html,
      tag: 'password_reset',
    });
  }

  async sendPasswordChanged(input: {
    to: string;
    fullName: string;
    studioName: string;
    changedAt: Date | string;
    timezone: string;
  }): Promise<EmailSendResult> {
    const forgotPasswordUrl = `${resolvePublicAppUrl()}/lupa-sandi`;
    const built = buildPasswordChangedEmail({ ...input, forgotPasswordUrl });
    return this.sendSafe({
      to: input.to,
      subject: built.subject,
      text: built.text,
      html: built.html,
      tag: 'password_changed',
    });
  }

  async sendBookingConfirmation(input: {
    to: string;
    fullName: string;
    studioName: string;
    classTitle: string;
    startsAt: Date | string;
    timezone: string;
    bookingCode: string;
  }): Promise<EmailSendResult> {
    const dashboardUrl = `${resolvePublicAppUrl()}/dashboard/bookings`;
    const built = buildBookingConfirmationEmail({ ...input, dashboardUrl });
    return this.sendSafe({
      to: input.to,
      subject: built.subject,
      text: built.text,
      html: built.html,
      tag: 'booking_confirmed',
    });
  }

  async sendSessionCancelledByStudio(input: {
    to: string;
    fullName: string;
    studioName: string;
    classTitle: string;
    startsAt: Date | string;
    timezone: string;
    refundSummary: string;
  }): Promise<EmailSendResult> {
    const dashboardUrl = `${resolvePublicAppUrl()}/dashboard/bookings`;
    const built = buildSessionCancelledEmail({ ...input, dashboardUrl });
    return this.sendSafe({
      to: input.to,
      subject: built.subject,
      text: built.text,
      html: built.html,
      tag: 'session_cancelled_by_studio',
    });
  }
}
