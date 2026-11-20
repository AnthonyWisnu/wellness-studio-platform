import type { EmailAdapter, EmailMessage, EmailSendResult } from '../mail.types';

export class ResendEmailAdapter implements EmailAdapter {
  readonly provider = 'resend' as const;

  constructor(
    private readonly apiKey: string,
    private readonly from: string,
    private readonly defaultReplyTo?: string,
  ) {}

  async send(message: EmailMessage): Promise<EmailSendResult> {
    const payload: Record<string, unknown> = {
      from: this.from,
      to: [message.to],
      subject: message.subject,
      text: message.text,
      html: message.html,
    };
    const replyTo = message.replyTo ?? this.defaultReplyTo;
    if (replyTo) payload.reply_to = replyTo;

    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(10_000),
    });

    if (!response.ok) {
      const detail = await response.text().catch(() => '');
      throw new Error(`Resend API error ${response.status}: ${detail.slice(0, 200)}`);
    }

    const body = (await response.json().catch(() => ({}))) as { id?: string };
    return { delivered: true, provider: this.provider, messageId: body.id };
  }
}
