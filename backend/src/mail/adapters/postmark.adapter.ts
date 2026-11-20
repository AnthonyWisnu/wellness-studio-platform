import type { EmailAdapter, EmailMessage, EmailSendResult } from '../mail.types';

export class PostmarkEmailAdapter implements EmailAdapter {
  readonly provider = 'postmark' as const;

  constructor(
    private readonly serverToken: string,
    private readonly from: string,
    private readonly defaultReplyTo?: string,
    private readonly messageStream = 'outbound',
  ) {}

  async send(message: EmailMessage): Promise<EmailSendResult> {
    const payload: Record<string, unknown> = {
      From: this.from,
      To: message.to,
      Subject: message.subject,
      TextBody: message.text,
      HtmlBody: message.html,
      MessageStream: this.messageStream,
    };
    const replyTo = message.replyTo ?? this.defaultReplyTo;
    if (replyTo) payload.ReplyTo = replyTo;
    if (message.tag) payload.Tag = message.tag;

    const response = await fetch('https://api.postmarkapp.com/email', {
      method: 'POST',
      headers: {
        'X-Postmark-Server-Token': this.serverToken,
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(10_000),
    });

    if (!response.ok) {
      const detail = await response.text().catch(() => '');
      throw new Error(`Postmark API error ${response.status}: ${detail.slice(0, 200)}`);
    }

    const body = (await response.json().catch(() => ({}))) as { MessageID?: string };
    return { delivered: true, provider: this.provider, messageId: body.MessageID };
  }
}
