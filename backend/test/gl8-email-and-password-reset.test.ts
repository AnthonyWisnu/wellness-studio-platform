import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createEmailAdapter, MailService } from '../src/mail/mail.service';
import {
  buildBookingConfirmationEmail,
  buildPasswordResetEmail,
  buildSessionCancelledEmail,
} from '../src/mail/mail.templates';
import { hashResetToken } from '../src/auth/services/password-reset.service';

const repoRoot = join(process.cwd(), '..');

test('GL-8: createEmailAdapter mendukung disabled, console, resend, postmark, smtp dan menolak konfigurasi tidak lengkap', () => {
  assert.equal(createEmailAdapter({}).provider, 'disabled');
  assert.equal(createEmailAdapter({ MAIL_PROVIDER: 'console' }).provider, 'console');
  assert.equal(
    createEmailAdapter({ MAIL_PROVIDER: 'resend', MAIL_RESEND_API_KEY: 're_test_key' }).provider,
    'resend',
  );
  assert.equal(
    createEmailAdapter({ MAIL_PROVIDER: 'postmark', MAIL_POSTMARK_SERVER_TOKEN: 'pm_test_tok' }).provider,
    'postmark',
  );
  assert.equal(
    createEmailAdapter({ MAIL_PROVIDER: 'smtp', SMTP_HOST: 'smtp.example.test', SMTP_PORT: '587' }).provider,
    'smtp',
  );

  assert.throws(() => createEmailAdapter({ MAIL_PROVIDER: 'resend' }), /MAIL_RESEND_API_KEY/);
  assert.throws(() => createEmailAdapter({ MAIL_PROVIDER: 'postmark' }), /MAIL_POSTMARK_SERVER_TOKEN/);
  assert.throws(() => createEmailAdapter({ MAIL_PROVIDER: 'smtp' }), /SMTP_HOST/);
  assert.throws(() => createEmailAdapter({ MAIL_PROVIDER: 'unknown_vendor' }), /tidak didukung/);
});

test('GL-8: MailService.sendSafe tidak pernah melempar error saat adapter email gagal (non-blocking)', async () => {
  const mail = new MailService();
  mail.setAdapter({
    provider: 'resend',
    send: async () => {
      throw new Error('Upstream SMTP/API timeout');
    },
  });

  const result = await mail.sendBookingConfirmation({
    to: 'member@studio.test',
    fullName: 'Ayu',
    studioName: 'Studio Bali',
    classTitle: 'Gentle Flow',
    startsAt: new Date('2026-06-01T17:30:00.000Z'),
    timezone: 'Asia/Makassar',
    bookingCode: 'WEL-20260602-ABCD',
  });

  assert.equal(result.delivered, false);
  assert.equal(result.provider, 'resend');
  assert.equal(result.skippedReason, 'provider_error');
});

test('GL-8: template email mensterilkan HTML, memakai WITA, dan hashResetToken menghasilkan SHA-256 deterministik', () => {
  const reset = buildPasswordResetEmail({
    studioName: 'Studio <Bali>',
    fullName: 'Ayu "Test" <script>',
    resetUrl: 'https://studio.test/reset-sandi?token=abc',
    ttlMinutes: 30,
  });
  assert.ok(!reset.html.includes('<script>'));
  assert.ok(reset.html.includes('&lt;script&gt;'));
  assert.ok(reset.text.includes('30 menit'));

  const confirm = buildBookingConfirmationEmail({
    studioName: 'Studio Bali',
    fullName: 'Made',
    classTitle: 'Morning Pilates',
    startsAt: new Date('2026-06-01T17:30:00.000Z'),
    timezone: 'Asia/Makassar',
    bookingCode: 'WEL-20260602-1234',
    dashboardUrl: 'https://studio.test/dashboard/bookings',
  });
  assert.ok(confirm.text.includes('2026-06-02 01:30:00 WITA'));
  assert.ok(confirm.text.includes('WEL-20260602-1234'));

  const cancel = buildSessionCancelledEmail({
    studioName: 'Studio Bali',
    fullName: 'Made',
    classTitle: 'Morning Pilates',
    startsAt: new Date('2026-06-01T17:30:00.000Z'),
    timezone: 'Asia/Makassar',
    refundSummary: 'Dana Rp 150.000 dikembalikan ke saldo dompet Anda.',
    dashboardUrl: 'https://studio.test/dashboard/bookings',
  });
  assert.ok(cancel.text.includes('2026-06-02 01:30:00 WITA'));
  assert.ok(cancel.text.includes('Rp 150.000'));

  const h1 = hashResetToken('sample-raw-token-value-12345678901234567890');
  const h2 = hashResetToken('  sample-raw-token-value-12345678901234567890  ');
  assert.equal(h1.length, 64);
  assert.equal(h1, h2);
  assert.notEqual(h1, 'sample-raw-token-value-12345678901234567890');
});

test('GL-7, GL-8, & GL-9: aset SEO, kebersihan paket font/SVG, panduan SPF/DKIM/DMARC, CI GitHub Actions, dan panduan staf tersedia', () => {
  assert.equal(existsSync(join(repoRoot, 'frontend', 'public', 'images', 'wellness-mark.svg')), false);
  assert.equal(existsSync(join(repoRoot, 'frontend', 'public', 'robots.txt')), true);

  const fePkg = readFileSync(join(repoRoot, 'frontend', 'package.json'), 'utf8');
  assert.doesNotMatch(fePkg, /@fontsource\/(cormorant-garamond|manrope|playfair-display)/);
  assert.match(fePkg, /@fontsource\/plus-jakarta-sans/);

  const emailDoc = readFileSync(join(repoRoot, 'deploy', 'EMAIL_SETUP.md'), 'utf8');
  assert.match(emailDoc, /SPF/);
  assert.match(emailDoc, /DKIM/);
  assert.match(emailDoc, /DMARC/);
  assert.match(emailDoc, /resend/i);
  assert.match(emailDoc, /postmark/i);
  assert.match(emailDoc, /smtp/i);

  const ciYaml = readFileSync(join(repoRoot, '.github', 'workflows', 'ci.yml'), 'utf8');
  assert.match(ciYaml, /postgres:16-alpine/);
  assert.match(ciYaml, /test:integration/);
  assert.match(ciYaml, /build:prod/);
  assert.match(ciYaml, /audit --omit=dev/);

  const archPath = existsSync(join(repoRoot, 'docs', 'ARCHITECTURE.md'))
    ? join(repoRoot, 'docs', 'ARCHITECTURE.md')
    : join(repoRoot, 'ARCHITECTURE.md');
  const arch = readFileSync(archPath, 'utf8');
  assert.match(arch, /001-033/);
  assert.doesNotMatch(arch, /024_allow_svg_media|TUGAS_BESAR/);

  const staffGuide = readFileSync(join(repoRoot, 'docs', '06_go_live', 'STAFF_GUIDE.md'), 'utf8');
  assert.match(staffGuide, /Scanner 2D QR USB\/Bluetooth/i);
  assert.match(staffGuide, /Perlu Tinjauan/);
});
