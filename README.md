# Wellness Studio Platform

Platform manajemen operasional studio wellness (Yoga, Pilates, dan Recovery) berbasis arsitektur **API-First**. Mencakup portal publik berbasis Headless CMS, reservasi kelas transaksional, integrasi pembayaran Midtrans Snap, dompet digital & pencairan saldo, presensi dua tahap berbasis QR, manajemen loker, event komunitas, serta perlindungan data pribadi sesuai UU PDP.

---

## Ringkasan Arsitektur & Stack Teknologi

| Lapisan | Teknologi | Deskripsi Singkat |
|---|---|---|
| **Backend API** | Node.js 22 LTS, NestJS 11, TypeScript 5.8, Express 5 | Otoritas tunggal aturan bisnis, validasi DTO, otorisasi RBAC, kriptografi, dan worker terjadwal |
| **Basis Data** | PostgreSQL 16 (`pg`, `pgcrypto`, `citext`, `btree_gist`) | 35 migrasi SQL transaksional berurut, penguncian kursi pesimistis (`FOR UPDATE`), dan peran least-privilege |
| **Frontend SPA** | React 19, Vite 6, TypeScript 5.8, `lucide-react`, `qrcode` | Code-splitting `React.lazy`, desain responsif desktop & mobile, font lokal `@fontsource/plus-jakarta-sans` |
| **Pembayaran** | Midtrans Snap API (Sandbox & Production) | Dukungan API Key & Signature Secret Key terpisah, verifikasi webhook `SHA-512` + `timingSafeEqual`, sinkronisasi Status API |
| **Keamanan & Sesi** | `helmet`, `express-session`, `connect-pg-simple`, `csrf-sync`, `@nestjs/throttler` | Cookie `HttpOnly` + `SameSite=Lax` + `Secure`, rate limit berbasis PostgreSQL, lockout brute-force, enkripsi `AES-256-GCM` |
| **Email Transaksional** | Adapter modular (`Resend`, `Postmark`, `SMTP`, `Console`) | Pengiriman non-blocking untuk reset kata sandi, konfirmasi reservasi, dan notifikasi pembatalan |
| **Infrastruktur** | Docker Compose, Host Nginx HTTPS + Certbot, `age` backup | Container non-root `read_only`, jaringan PostgreSQL internal, backup terenkripsi terverifikasi |

---

## Fitur Utama

### Portal Publik & Headless CMS
- **Beranda Editorial, Jadwal, Membership, Kontak, dan Event Komunitas**: Konten halaman, galeri, serta slide hero dikelola langsung oleh staf melalui CMS (draf & publikasi).
- **Halaman Legal Terstruktur**: Kebijakan Privasi, Syarat & Ketentuan, Kebijakan Cookie, dan Persetujuan Data Kesehatan terintegrasi dengan pencatatan persetujuan pengguna.
- **Pendaftaran Event Komunitas**: Mendukung sesi gratis maupun berbayar melalui Midtrans, tiket QR elektronik, dan tautan peta lokasi tervalidasi HTTPS.

### Reservasi, Membership, & Pembayaran
- **Penguncian Kursi Pesimistis**: Mencegah *double booking* melalui transaksi PostgreSQL (`FOR UPDATE`), `Idempotency-Key`, dan jendela *seat hold* yang dapat dikonfigurasi.
- **Integrasi Midtrans Fleksibel**: Kredensial Midtrans (Merchant ID, Client Key, Server API Key, dan Signature Secret Key opsional) dikelola melalui panel **Pengaturan Pembayaran** tanpa hardcode di kode sumber, disimpan terenkripsi `AES-256-GCM` di database.
- **Dompet Digital & Pencairan Saldo**: Pengembalian dana pembatalan kelas tercatat pada ledger dompet yang diaudit; pelanggan dapat mengajukan penarikan saldo dan staf keuangan memproses transfer beserta unggahan bukti transfer terisolasi.

### Operasional Studio, Presensi 2-Tahap, & Kesehatan
- **Check-In Lobi & Presensi Pelatih**: Staf front desk memindai kode booking/QR di lobi (jendela check-in mulai 60 menit sebelum sesi), sementara pelatih mengelola daftar hadir murid, pencarian peserta, dan melihat ringkasan kondisi kesehatan khusus sesi terkait.
- **Manajemen Loker & Jadwal Mingguan**: Penugasan loker untuk member aktif serta generator jadwal mingguan yang otomatis menyinkronkan sesi mendatang tanpa mengganggu sesi yang sudah memiliki reservasi.
- **Kokpit Eksekutif & Laporan Keuangan**: Metrik okupansi bulanan sesuai zona waktu studio (`Asia/Makassar`), pelacakan transaksi dispute/chargeback, rekonsiliasi manual status Midtrans, dan ekspor laporan CSV.

---

## Arsitektur Peran & Hak Akses Dinamis (RBAC)

Sistem menggunakan **4 peran resmi** dengan granularitas izin modular pada peran Staf Admin:

| Peran | Kode Role | Cakupan Utama |
|---|---|---|
| **Superadmin** | `superadmin` | Akses penuh lintas modul, pengaturan gerbang pembayaran Midtrans, manajemen seluruh akun & izin staf, koreksi presensi, serta kokpit eksekutif |
| **Staf Admin** | `admin` | Peran operasional dinamis yang dapat dikombinasikan dari **9 izin modular** (tersedia preset: *Front Desk*, *Operasional Studio*, *Staf Keuangan*, dan *Manajer Penuh*) |
| **Pelatih** | `coach` | Jadwal mengajar pribadi, daftar peserta, pencatatan presensi kelas, pencarian murid, dan akses catatan kesehatan murid pada sesi yang diajar |
| **Pelanggan** | `customer` | Reservasi kelas, pembelian membership, e-ticket QR, profil kesehatan, saldo dompet & pengajuan pencairan, serta manajemen privasi akun |

### Daftar 9 Izin Modular Staf Admin

| Kode Izin | Cakupan Operasional |
|---|---|
| `front_desk` | Verifikasi QR & check-in lobi pelanggan |
| `lockers` | Penugasan dan pelepasan matriks loker studio |
| `classes_schedule` | Jenis kelas, jadwal mingguan, dan sesi kelas |
| `community_events` | Pengelolaan event komunitas, brosur QR, dan roster peserta |
| `studio_content` | Headless CMS halaman publik dan pustaka media |
| `studio_policy` | Konfigurasi kebijakan reservasi, pembatalan, dan cut-off studio |
| `finance_reports` | Riwayat transaksi, metrik keuangan, ekspor CSV, dan sinkronisasi status pembayaran |
| `finance_payouts` | Peninjauan rekening terenkripsi dan penyelesaian pencairan saldo pelanggan |
| `staff_management` | Pengelolaan akun staf, pelatih, pelanggan, dan pengaturan hak akses |

---

## Keamanan & Kepatuhan Data (UU PDP)

- **Enkripsi Terpisah (`AES-256-GCM` dengan rotasi multi-kunci `key_id`)**:
  - Kredensial Midtrans (`MIDTRANS_SETTINGS_KEY`)
  - Catatan kesehatan pelanggan (`HEALTH_DATA_KEYS`, terikat AAD per `customerId`, mensyaratkan persetujuan eksplisit)
  - Detail rekening/e-wallet pencairan saldo (`PAYOUT_DATA_KEYS`, tersamarkan bagi staf tanpa izin `finance_payouts`)
- **Autentikasi & Perlindungan Sesi**: Password di-hash menggunakan `scrypt` (`N=32768, r=8, p=1`) dengan pembatas antrean konkurensi dan perbandingan waktu konstan, lockout akun setelah kegagalan berulang, serta token reset kata sandi 32-byte sekali pakai yang hanya disimpan sebagai hash `SHA-256`.
- **Proteksi API & Log**: Header keamanan `Helmet`, validasi ketat `class-validator` (`whitelist` + `forbidNonWhitelisted`), proteksi CSRF (`csrf-sync`), rate limiter terdistribusi berbasis PostgreSQL, serta redaksi otomatis kredensial dan token pada seluruh log aplikasi.
- **Upload Media Raster Murni**: Validasi *magic bytes* khusus `JPEG`, `PNG`, dan `WebP` (SVG dinonaktifkan sepenuhnya). Avatar pengguna dan bukti transfer disimpan terisolasi di balik endpoint terautentikasi.
- **Hak Subjek Data UU PDP**: Pencatatan persetujuan (*append-only* di `user_consents`), ekspor data pribadi mandiri (`GET /api/v1/me/privacy/export`), penghapusan/anonimisasi akun mandiri (`DELETE /api/v1/me/privacy/account`), dan pembersihan otomatis snapshot kesehatan pasca masa retensi.

---

## Struktur Direktori

```text
.
├── backend/
│   ├── Dockerfile                 # Multi-stage non-root Node 22 Alpine + HEALTHCHECK
│   ├── .env.example               # Template konfigurasi environment backend
│   ├── migrations/                # 35 berkas migrasi SQL berurut (001 - 035)
│   ├── scripts/                   # CLI migrasi, pembangkit secret, inisialisasi studio, provisioning owner
│   ├── src/                       # Modul NestJS (auth, booking, catalog, attendance, events, finance, health, lockers, mail, membership, payments, content, config, shared)
│   └── test/                      # Unit test & suite integration test HTTP (PostgreSQL 16)
├── frontend/
│   ├── Dockerfile                 # Build Vite + Nginx unprivileged
│   ├── nginx.conf                 # Konfigurasi SPA, gzip, dan cache aset statis
│   ├── public/                    # Aset gambar teroptimasi (WebP/JPEG) & robots.txt
│   └── src/                       # Aplikasi SPA React per domain fitur & komponen bersama
├── deploy/
│   ├── compose.prod.yaml          # Stack Docker Compose produksi terisolasi (db, backend, frontend)
│   ├── db/                        # Skrip inisialisasi peran least-privilege (wellness_migrator & wellness_app)
│   ├── env/.env.production.example# Template variabel lingkungan produksi
│   ├── nginx/                     # Konfigurasi reverse proxy HTTPS + Certbot bootstrap
│   └── scripts/                   # Skrip backup terenkripsi age & uji pemulihan
├── THIRD_PARTY_LICENSES.txt       # Inventaris lisensi dependensi produksi & font OFL-1.1
└── README.md
```

---

## Panduan Pengembangan Lokal

### Prasyarat
- **Node.js 22 LTS** dan **npm 10+**
- **PostgreSQL 16**

### 1. Konfigurasi Environment Backend
Salin template konfigurasi dan bangkitkan seluruh kunci rahasia acak secara lokal (jangan pernah menyalin atau mengunggah berkas `.env` ke repositori):

```bash
cp backend/.env.example backend/.env
cd backend
npm ci
npm run secrets:generate
```

Salin hasil kunci acak ke `backend/.env` dan sesuaikan `DATABASE_URL` dengan instans PostgreSQL 16 lokal Anda.

### 2. Migrasi Skema & Provisioning Akun Pemilik
Jalankan migrasi skema database serta inisialisasi akun Superadmin pertama melalui CLI:

```bash
cd backend
npm run migrate
npm run build

PROVISION_OWNER_EMAIL="owner@studio.local" \
PROVISION_OWNER_CONFIRM="owner@studio.local" \
PROVISION_OWNER_PASSWORD="GantiPasswordKuatMinimal16Karakter!" \
npm run owner:provision
```

### 3. Menjalankan Aplikasi Lokal

```bash
# Terminal 1 - Backend API (http://127.0.0.1:3000)
cd backend
npm run dev

# Terminal 2 - Frontend SPA (http://127.0.0.1:5173)
cd frontend
npm ci
npm run dev
```

Setelah login sebagai Superadmin, konfigurasikan kredensial Midtrans Sandbox atau Production melalui menu **Pengaturan Pembayaran** di dasbor (kredensial akan dienkripsi otomatis oleh backend).

---

## Pengujian & Pemeriksaan Kualitas

### Backend
```bash
cd backend
npm run lint                # Pemeriksaan ESLint (src, scripts, test)
npm test                    # Kompilasi TypeScript + seluruh unit test
npm run test:integration    # Integration test HTTP terhadap PostgreSQL 16 (membutuhkan TEST_DATABASE_URL)
npm run build:prod          # Build produksi bersih (tanpa sourcemap dan tanpa direktori test)
npm audit --omit=dev        # Audit kerentanan dependensi produksi
```

### Frontend
```bash
cd frontend
npm run lint                    # Pemeriksaan ESLint
npm run test:payment-feedback   # Unit test status umpan balik pembayaran
npm run test:content-mode       # Unit test guard mode konten demo vs produksi
npm run build                   # Validasi mode konten, type-check TypeScript, dan bundle produksi Vite
npm audit --omit=dev            # Audit kerentanan dependensi produksi
```

---

## Ringkasan Deploy Produksi

1. **Siapkan Konfigurasi Produksi**: Salin `deploy/env/.env.production.example` menjadi `deploy/env/.env.production` dengan izin berkas `600`, lalu isi kunci acak baru hasil `generate-secrets.js` yang unik untuk lingkungan server.
2. **Database Least-Privilege**: Jalankan layanan PostgreSQL dari `deploy/compose.prod.yaml`, eksekusi migrasi memakai peran `wellness_migrator`, lalu terapkan izin minimal untuk peran runtime `wellness_app` melalui `deploy/db/apply-app-grants.sql`.
3. **Inisialisasi Studio & Pemilik**: Jalankan `dist/scripts/init-production-studio.js` dan `dist/scripts/provision-owner.js` untuk menyiapkan identitas studio serta akun Superadmin awal tanpa data demo.
4. **Reverse Proxy & TLS**: Terapkan konfigurasi Host Nginx pada `deploy/nginx/` bersama sertifikat TLS Let's Encrypt (Certbot), header HSTS/CSP, dan pembatasan ukuran payload.
5. **Konfigurasi Pembayaran & Email**: Atur kredensial Midtrans melalui panel **Pengaturan Pembayaran**, daftarkan Notification URL `https://<domain-studio>/api/v1/webhooks/midtrans`, dan lengkapi konfigurasi DNS SPF/DKIM/DMARC untuk penyedia email pilihan Anda.
6. **Backup Terenkripsi**: Jadwalkan `deploy/scripts/backup-prod.sh` (PostgreSQL + unggahan media terenkripsi `age`) dan lakukan uji pemulihan berkala dengan `deploy/scripts/restore-test.sh`.

---

## Lisensi & Atribusi

Kode sumber aplikasi ini bersifat privat (`UNLICENSED`). Daftar lengkap lisensi paket pihak ketiga produksi serta font `SIL OFL-1.1` tersedia pada berkas [THIRD_PARTY_LICENSES.txt](THIRD_PARTY_LICENSES.txt).
