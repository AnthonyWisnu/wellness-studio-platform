export type MailProviderName = 'disabled' | 'console' | 'resend' | 'postmark' | 'smtp';

export type EmailMessage = {
  to: string;
  subject: string;
  text: string;
  html: string;
  replyTo?: string;
  tag?: string;
};

export type EmailSendResult = {
  delivered: boolean;
  provider: MailProviderName;
  messageId?: string;
  skippedReason?: string;
};

export interface EmailAdapter {
  readonly provider: MailProviderName;
  send(message: EmailMessage): Promise<EmailSendResult>;
}
