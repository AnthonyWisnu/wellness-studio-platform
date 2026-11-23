import { formatTimestampInTimezone } from '../finance/utils/csv';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function wrapHtml(studioName: string, heading: string, bodyHtml: string): string {
  return `<!doctype html>
<html lang="id">
  <body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; color: #0f172a; line-height: 1.6; max-width: 560px; margin: 0 auto; padding: 24px;">
    <p style="font-size: 12px; letter-spacing: 0.08em; text-transform: uppercase; color: #475569; margin: 0 0 8px;">${escapeHtml(studioName)}</p>
    <h1 style="font-size: 20px; margin: 0 0 16px;">${escapeHtml(heading)}</h1>
    ${bodyHtml}
    <hr style="border: 0; border-top: 1px solid #e2e8f0; margin: 24px 0 12px;" />
    <p style="font-size: 12px; color: #64748b; margin: 0;">Email ini dikirim otomatis oleh ${escapeHtml(studioName)}. Mohon jangan meneruskan tautan keamanan kepada pihak lain.</p>
  </body>
</html>`;
}

export function buildPasswordResetEmail(input: {
  studioName: string;
  fullName: string;
  resetUrl: string;
  ttlMinutes: number;
}): { subject: string; text: string; html: string } {
  const subject = `Atur Ulang Kata Sandi - ${input.studioName}`;
  const text = [
    `Halo ${input.fullName},`,
    '',
    `Kami menerima permintaan pengaturan ulang kata sandi untuk akun Anda di ${input.studioName}.`,
    `Buka tautan berikut dalam ${input.ttlMinutes} menit (hanya berlaku sekali pakai):`,
    input.resetUrl,
    '',
    'Jika Anda tidak merasa meminta pengaturan ulang kata sandi, abaikan email ini. Kata sandi akun Anda tetap aman dan tidak berubah.',
  ].join('\n');

  const html = wrapHtml(
    input.studioName,
    'Atur Ulang Kata Sandi',
    `<p>Halo <strong>${escapeHtml(input.fullName)}</strong>,</p>
     <p>Kami menerima permintaan pengaturan ulang kata sandi untuk akun Anda. Tautan di bawah berlaku sekali pakai selama <strong>${input.ttlMinutes} menit</strong>:</p>
     <p style="margin: 20px 0;"><a href="${escapeHtml(input.resetUrl)}" style="display: inline-block; background: #0f172a; color: #ffffff; text-decoration: none; padding: 12px 20px; font-weight: 600;">Atur Ulang Kata Sandi</a></p>
     <p style="font-size: 13px; color: #475569; word-break: break-all;">Jika tombol tidak berfungsi, salin tautan ini ke browser:<br />${escapeHtml(input.resetUrl)}</p>
     <p style="font-size: 13px; color: #475569;">Jika Anda tidak meminta pengaturan ulang ini, abaikan email ini.</p>`,
  );

  return { subject, text, html };
}

export function buildPasswordChangedEmail(input: {
  studioName: string;
  fullName: string;
  changedAt: Date | string;
  timezone: string;
  forgotPasswordUrl: string;
}): { subject: string; text: string; html: string } {
  const when = formatTimestampInTimezone(input.changedAt, input.timezone);
  const subject = `Kata Sandi Akun Diperbarui - ${input.studioName}`;
  const text = [
    `Halo ${input.fullName},`,
    '',
    `Kata sandi akun Anda di ${input.studioName} telah berhasil diperbarui pada ${when}.`,
    'Demi keamanan, seluruh sesi login pada perangkat lain telah dikeluarkan secara otomatis.',
    '',
    'Jika Anda tidak melakukan perubahan ini, segera atur ulang kata sandi melalui tautan berikut dan hubungi resepsionis studio:',
    input.forgotPasswordUrl,
  ].join('\n');

  const html = wrapHtml(
    input.studioName,
    'Kata Sandi Akun Diperbarui',
    `<p>Halo <strong>${escapeHtml(input.fullName)}</strong>,</p>
     <p>Kata sandi akun Anda telah berhasil diperbarui pada <strong>${escapeHtml(when)}</strong>.</p>
     <p>Demi keamanan, seluruh sesi login pada perangkat lain telah dikeluarkan secara otomatis.</p>
     <p style="font-size: 13px; color: #475569;">Jika Anda tidak merasa melakukan perubahan ini, segera amankan akun Anda melalui halaman lupa kata sandi dan hubungi resepsionis studio:</p>
     <p style="margin: 16px 0;"><a href="${escapeHtml(input.forgotPasswordUrl)}" style="display: inline-block; background: #0f172a; color: #ffffff; text-decoration: none; padding: 12px 20px; font-weight: 600;">Amankan Akun</a></p>`,
  );

  return { subject, text, html };
}

export function buildBookingConfirmationEmail(input: {
  studioName: string;
  fullName: string;
  classTitle: string;
  startsAt: Date | string;
  timezone: string;
  bookingCode: string;
  dashboardUrl: string;
}): { subject: string; text: string; html: string } {
  const when = formatTimestampInTimezone(input.startsAt, input.timezone);
  const subject = `Konfirmasi Booking: ${input.classTitle} (${input.bookingCode})`;
  const text = [
    `Halo ${input.fullName},`,
    '',
    `Reservasi kelas Anda di ${input.studioName} telah terkonfirmasi.`,
    `Kelas: ${input.classTitle}`,
    `Jadwal: ${when}`,
    `Kode E-Ticket: ${input.bookingCode}`,
    '',
    `Tunjukkan kode atau QR E-Ticket di Dashboard saat tiba di studio:`,
    input.dashboardUrl,
  ].join('\n');

  const html = wrapHtml(
    input.studioName,
    'Booking Kelas Terkonfirmasi',
    `<p>Halo <strong>${escapeHtml(input.fullName)}</strong>,</p>
     <p>Reservasi kelas Anda telah terkonfirmasi. Berikut detail tiket Anda:</p>
     <table style="width: 100%; border-collapse: collapse; margin: 16px 0; font-size: 14px;">
       <tr><td style="padding: 8px 0; color: #475569;">Kelas</td><td style="padding: 8px 0; font-weight: 600;">${escapeHtml(input.classTitle)}</td></tr>
       <tr><td style="padding: 8px 0; color: #475569;">Jadwal</td><td style="padding: 8px 0; font-weight: 600;">${escapeHtml(when)}</td></tr>
       <tr><td style="padding: 8px 0; color: #475569;">Kode E-Ticket</td><td style="padding: 8px 0; font-weight: 700; letter-spacing: 0.04em;">${escapeHtml(input.bookingCode)}</td></tr>
     </table>
     <p>Tunjukkan kode tiket atau QR E-Ticket pada Dashboard kepada resepsionis saat check-in di lobi.</p>
     <p style="margin: 20px 0;"><a href="${escapeHtml(input.dashboardUrl)}" style="display: inline-block; background: #0f172a; color: #ffffff; text-decoration: none; padding: 12px 20px; font-weight: 600;">Buka Dashboard &amp; E-Ticket</a></p>`,
  );

  return { subject, text, html };
}

export function buildSessionCancelledEmail(input: {
  studioName: string;
  fullName: string;
  classTitle: string;
  startsAt: Date | string;
  timezone: string;
  refundSummary: string;
  dashboardUrl: string;
}): { subject: string; text: string; html: string } {
  const when = formatTimestampInTimezone(input.startsAt, input.timezone);
  const subject = `Pemberitahuan Pembatalan Kelas: ${input.classTitle}`;
  const text = [
    `Halo ${input.fullName},`,
    '',
    `Mohon maaf, sesi kelas ${input.classTitle} pada ${when} di ${input.studioName} terpaksa dibatalkan oleh pihak studio.`,
    `Pengembalian hak Anda: ${input.refundSummary}`,
    '',
    `Silakan periksa saldo/kuota terbaru dan pilih jadwal pengganti melalui Dashboard:`,
    input.dashboardUrl,
  ].join('\n');

  const html = wrapHtml(
    input.studioName,
    'Pemberitahuan Pembatalan Kelas oleh Studio',
    `<p>Halo <strong>${escapeHtml(input.fullName)}</strong>,</p>
     <p>Mohon maaf, sesi kelas berikut terpaksa dibatalkan oleh pihak studio:</p>
     <table style="width: 100%; border-collapse: collapse; margin: 16px 0; font-size: 14px;">
       <tr><td style="padding: 8px 0; color: #475569;">Kelas</td><td style="padding: 8px 0; font-weight: 600;">${escapeHtml(input.classTitle)}</td></tr>
       <tr><td style="padding: 8px 0; color: #475569;">Jadwal Semula</td><td style="padding: 8px 0; font-weight: 600;">${escapeHtml(when)}</td></tr>
       <tr><td style="padding: 8px 0; color: #475569;">Pengembalian Hak</td><td style="padding: 8px 0; font-weight: 600;">${escapeHtml(input.refundSummary)}</td></tr>
     </table>
     <p style="margin: 20px 0;"><a href="${escapeHtml(input.dashboardUrl)}" style="display: inline-block; background: #0f172a; color: #ffffff; text-decoration: none; padding: 12px 20px; font-weight: 600;">Lihat Jadwal &amp; Saldo di Dashboard</a></p>`,
  );

  return { subject, text, html };
}
