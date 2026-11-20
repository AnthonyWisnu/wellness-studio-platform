import nodemailer, { type Transporter } from 'nodemailer';
import type { EmailAdapter, EmailMessage, EmailSendResult } from '../mail.types';

export type SmtpAdapterConfig = {
  host: string;
  port: number;
  secure: boolean;
  user?: string;
  pass?: string;
  from: string;
  defaultReplyTo?: string;
};

export class SmtpEmailAdapter implements EmailAdapter {
  readonly provider = 'smtp' as const;
  private readonly transporter: Transporter;

  constructor(private readonly config: SmtpAdapterConfig) {
    this.transporter = nodemailer.createTransport({
      host: config.host,
      port: config.port,
      secure: config.secure,
      auth: config.user ? { user: config.user, pass: config.pass ?? '' } : undefined,
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 15_000,
    });
  }

  async send(message: EmailMessage): Promise<EmailSendResult> {
    const info = await this.transporter.sendMail({
      from: this.config.from,
      to: message.to,
      replyTo: message.replyTo ?? this.config.defaultReplyTo,
      subject: message.subject,
      text: message.text,
      html: message.html,
    });
    return {
      delivered: true,
      provider: this.provider,
      messageId: typeof info.messageId === 'string' ? info.messageId : undefined,
    };
  }
}
