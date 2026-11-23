# Panduan Setup Email Transaksional & DNS (SPF, DKIM, DMARC)

Sistem mendukung pengiriman email transaksional melalui lapisan adapter (`backend/src/mail/`) sehingga studio **tidak terkunci pada satu vendor**. Pemilihan penyedia cukup diatur lewat variabel lingkungan `MAIL_PROVIDER` tanpa mengubah kode aplikasi.

## 1. Cakupan Email Aktif (Pra-Soft Launch)

1. **Lupa Kata Sandi Mandiri**: mengirim tautan sekali pakai (token acak tersimpan sebagai hash SHA-256 di database, masa berlaku default `30` menit).
2. **Konfirmasi Booking Kelas**: dikirim otomatis setelah reservasi kelas berstatus `confirmed` (baik gratis/kuota/saldo maupun setelah webhook/sinkronisasi Midtrans lunas), berisi jadwal WITA dan kode E-Ticket.
3. **Pembatalan Kelas oleh Studio**: dikirim otomatis ke seluruh peserta terdampak jika studio membatalkan sesi kelas, berisi ringkasan pengembalian kuota atau saldo dompet.

*(Email status pencairan saldo wallet sengaja ditunda ke fase berikutnya.)*

Semua pengiriman email berjalan secara **non-blocking**: apabila penyedia email mengalami gangguan sementara, transaksi booking, pembayaran Midtrans, maupun pembatalan tetap berhasil di database dan kegagalan dicatat pada log terstruktur.

---

## 2. Pilihan Penyedia (`MAIL_PROVIDER`)

Atur variabel berikut di `deploy/env/.env.production`:

| Nilai `MAIL_PROVIDER` | Kapan Dipakai | Variabel Wajib Tambahan |
|---|---|---|
| `disabled` | Default lokal/staging tanpa kirim email nyata | Tidak ada |
| `console` | Uji lokal/staging (mencatat metadata pengiriman ke log tanpa mencetak token rahasia) | Tidak ada |
| `resend` | Penyedia API modern (mudah, free tier tersedia) | `MAIL_FROM`, `MAIL_RESEND_API_KEY` |
| `postmark` | Penyedia email transaksional deliverability tinggi | `MAIL_FROM`, `MAIL_POSTMARK_SERVER_TOKEN` (opsional `MAIL_POSTMARK_STREAM=outbound`) |
| `smtp` | SMTP apa pun (Google Workspace Relay, Zoho Mail, Brevo SMTP, Amazon SES SMTP, Mailgun SMTP) | `MAIL_FROM`, `SMTP_HOST`, `SMTP_PORT` (`587` STARTTLS atau `465` TLS), `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS` |

Variabel umum tambahan:
- `MAIL_FROM`: contoh `Nama Studio <no-reply@domainstudio.id>` (wajib memakai domain terverifikasi milik studio, **jangan** memakai `@gmail.com`).
- `MAIL_REPLY_TO`: contoh `halo@domainstudio.id` (agar balasan pelanggan masuk ke kotak masuk admin studio).
- `PASSWORD_RESET_TTL_MINUTES`: masa berlaku tautan lupa sandi dalam menit (default `30`, rentang `5`-`120`).
- `PUBLIC_APP_URL`: URL HTTPS publik aplikasi (dipakai menyusun tautan `/reset-sandi` dan `/dashboard/bookings`).

---

## 3. Setup Wajib DNS: SPF, DKIM, dan DMARC

Tanpa tiga catatan DNS berikut, email lupa sandi dan konfirmasi tiket berisiko tinggi masuk folder **Spam** atau ditolak oleh Gmail, Yahoo, dan iCloud.

### A. SPF (Sender Policy Framework)
Menentukan server mana yang sah mengirim email atas nama domain studio (`domainstudio.id` atau subdomain khusus `mail.domainstudio.id`).

- **Tipe**: `TXT` | **Host/Name**: `@` (atau subdomain pengirim)
- **Aturan penting**: Satu domain hanya boleh memiliki **SATU** catatan `v=spf1`. Jika studio sudah memakai Google Workspace atau Zoho, gabungkan `include:` di dalam catatan yang sama.
- Contoh nilai `TXT`:
  - **Resend**: Resend biasanya memakai subdomain return-path `send.domainstudio.id` (ikutilah persis catatan `MX` + `TXT` yang diberikan dashboard Resend).
  - **Postmark**: Postmark memakai custom Return-Path `CNAME` (`pm-bounces.domainstudio.id` -> `pm.mtasv.net`) atau `include:spf.mtasv.net`.
  - **SMTP Google Workspace**: `v=spf1 include:_spf.google.com ~all`
  - **SMTP Zoho Mail**: `v=spf1 include:zoho.com ~all`
  - **Gabungan (contoh Google Workspace + Postmark)**: `v=spf1 include:_spf.google.com include:spf.mtasv.net ~all`

### B. DKIM (DomainKeys Identified Mail)
Menandatangani setiap email secara kriptografis agar penerima yakin isi email tidak dimodifikasi di tengah jalan.

- **Resend**: tambahkan 1 catatan `TXT` (`resend._domainkey.domainstudio.id`) persis seperti yang ditampilkan pada menu **Domains** di dashboard Resend.
- **Postmark**: tambahkan 1 catatan `TXT` (`<selector>._domainkey.domainstudio.id`) dari menu **Sender Signatures -> DNS Settings**.
- **SMTP (Google Workspace / Zoho / Brevo / SES)**: aktifkan DKIM di panel admin penyedia dan salin catatan `TXT` atau `CNAME` (`_domainkey`) ke DNS domain studio.

### C. DMARC (Domain-based Message Authentication, Reporting, and Conformance)
Memberi tahu server penerima (Gmail/Outlook) apa yang harus dilakukan bila SPF dan DKIM gagal, sekaligus mengirim laporan penyalahgunaan domain.

- **Tipe**: `TXT` | **Host/Name**: `_dmarc`
- **Tahap 1 (Minggu 1-2 pemantauan)**:
  ```text
  v=DMARC1; p=none; rua=mailto:dmarc-reports@domainstudio.id; adkim=r; aspf=r; pct=100
  ```
- **Tahap 2 (Setelah 2 minggu tidak ada email sah yang gagal SPF/DKIM)**: tingkatkan ke `p=quarantine`, lalu `p=reject`:
  ```text
  v=DMARC1; p=quarantine; rua=mailto:dmarc-reports@domainstudio.id; adkim=r; aspf=r; pct=100
  ```

---

## 4. Verifikasi Sebelum Soft Launch

1. Cek propagasi DNS dari terminal:
   ```bash
   dig +short TXT domainstudio.id
   dig +short TXT _dmarc.domainstudio.id
   ```
2. Pastikan status domain di dashboard penyedia (Resend / Postmark / panel SMTP) berstatus **Verified**.
3. Lakukan uji nyata pada 1 akun Gmail dan 1 akun Apple/Outlook:
   - Klik **Lupa kata sandi** di `/masuk`, pastikan email masuk ke **Inbox utama** (bukan Spam) dalam < 30 detik.
   - Cek "Show original" di Gmail: pastikan `SPF: PASS`, `DKIM: PASS`, dan `DMARC: PASS`.
   - Buka tautan reset, ganti sandi, lalu coba pakai tautan yang sama sekali lagi -> wajib ditolak (sekali pakai).
