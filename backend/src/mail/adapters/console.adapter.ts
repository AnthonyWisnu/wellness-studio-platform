import { randomUUID } from 'node:crypto';
import { appLogger } from '../../shared/logging/app-logger';
import type { EmailAdapter, EmailMessage, EmailSendResult } from '../mail.types';

export class DisabledEmailAdapter implements EmailAdapter {
  readonly provider = 'disabled' as const;

  async send(): Promise<EmailSendResult> {
    return { delivered: false, provider: this.provider, skippedReason: 'mail_disabled' };
  }
}

export class ConsoleEmailAdapter implements EmailAdapter {
  readonly provider = 'console' as const;

  async send(message: EmailMessage): Promise<EmailSendResult> {
    const messageId = `console-${randomUUID()}`;
    // Jangan mencetak isi body/token ke log agar tautan reset sandi tidak bocor ke agregator log.
    appLogger.info('ConsoleEmailAdapter', 'Email transaksional disimulasikan (mode console)', {
      messageId,
      toDomain: message.to.split('@')[1] ?? '',
      subject: message.subject,
      tag: message.tag ?? null,
    });
    return { delivered: true, provider: this.provider, messageId };
  }
}
