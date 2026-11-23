# SOP Tanggap Insiden Kegagalan Pelindungan Data Pribadi (UU PDP)

> **Catatan Kepatuhan**: Dokumen ini merupakan draf prosedur teknis dan operasional berdasarkan Pasal 46 UU No. 27 Tahun 2022 tentang Pelindungan Data Pribadi (UU PDP) dan PP No. 71 Tahun 2019. Wajib ditinjau serta disahkan oleh pengelola dan konsultan hukum studio sebelum operasional komersial.

## 1. Peran dan Penanggung Jawab

- **Pengendali Data Pribadi**: Badan usaha pengelola Studio Wellness Bali (menentukan keputusan hukum, komunikasi ke pelanggan, dan pelaporan ke lembaga pengawas PDP).
- **Tim Teknis / Prosesor Data**: Menjalankan isolasi teknis, preservasi log forensik, rotasi kredensial, dan pemulihan layanan.
- **Kontak PIC / DPO Studio**: `[ISI NAMA, EMAIL, DAN TELEPON PIC STUDIO]`
- **Kontak Konsultan Hukum**: `[ISI KONTAK KONSULTAN HUKUM STUDIO]`

## 2. Tahap 1: Deteksi dan Penahanan Cepat (0 sampai 4 Jam)

1. Konfirmasi indikasi insiden (akses tidak sah, kebocoran database/backup, pengambilalihan akun staf, anomali `audit_logs`, atau celah kritis yang dieksploitasi).
2. Lakukan penahanan (containment) tanpa menghapus bukti forensik:
   - Nonaktifkan akun staf/pengguna terdampak via `PATCH /api/v1/admin/accounts/:id/status` atau cabut seluruh sesi (`DELETE FROM "session"`).
   - Bila terjadi kompromi server/secret, hentikan akses publik sementara di Nginx dan segera rotasi `SESSION_SECRET`, password database, kunci `MIDTRANS_SETTINGS_KEY`, `HEALTH_DATA_KEYS`, `PAYOUT_DATA_KEYS`, serta Server Key Midtrans di dashboard Midtrans.
3. Simpan bukti forensik secara utuh (read-only):
   - Ekspor log container backend (termasuk `correlationId`), log Nginx access/error, tabel `audit_logs`, dan `payment_webhook_logs` pada rentang waktu insiden.

## 3. Tahap 2: Investigasi Dampak dan Klasifikasi Data (4 sampai 24 Jam)

Identifikasi secara faktual:
- Rentang waktu kejadian dan celah/vektor masuk.
- Kategori data pribadi terdampak: data umum (nama, email, riwayat booking) dan/atau data spesifik (catatan kesehatan, data keuangan/rekening pencairan) serta apakah data tersebut dalam kondisi terenkripsi (`health:v1:` / `payout:v1:`) dengan kunci yang tetap aman.
- Jumlah dan daftar subjek data (pelanggan/staf) terdampak.

## 4. Tahap 3: Pemberitahuan Wajib Maksimal 3x24 Jam (Pasal 46 UU PDP)

Apabila terbukti terjadi kegagalan pelindungan data pribadi, **Pengendali Data** wajib menyampaikan pemberitahuan tertulis **paling lambat 3x24 jam (72 jam)** sejak insiden diketahui kepada:
1. **Subjek Data Pribadi terdampak** (melalui email terdaftar / kanal resmi studio).
2. **Lembaga penyelenggara pelindungan data pribadi** (dan otoritas sektor terkait bila disyaratkan peraturan pelaksana).

### Template Minimal Isi Pemberitahuan Tertulis (Pasal 46 ayat 2 UU PDP)
- **Data pribadi yang terungkap**: rincian jenis data (mis. nama, email, dll.) secara jujur dan spesifik.
- **Kapan dan bagaimana data pribadi terungkap**: kronologi ringkas dan waktu deteksi/kejadian.
- **Upaya penanganan dan pemulihan**: langkah teknis yang sudah dilakukan oleh pengendali data (pencabutan sesi, rotasi kunci, penambalan celah, peningkatan pemantauan) serta saran langkah perlindungan bagi pelanggan (mis. penggantian kata sandi).
- **Kontak layanan pengaduan**: alamat email resmi dan saluran bantuan PIC privasi studio.

## 5. Tahap 4: Pemulihan, Post-Mortem, dan Dokumentasi

1. Verifikasi celah telah ditambal dan lakukan pengujian keamanan ulang sebelum layanan dibuka penuh.
2. Susun laporan post-mortem tertulis berisi akar masalah, timeline lengkap, dampak, perbaikan permanen, dan pembaruan kontrol keamanan.
3. Simpan seluruh dokumentasi insiden dan salinan pemberitahuan sebagai bukti kepatuhan audit.
