# Panduan Deploy Produksi (Ubuntu 24.04 VPS, Region Indonesia)

Dokumen ini menjelaskan langkah provisioning satu VPS Linux Ubuntu 24.04 dengan isolasi Docker Compose, PostgreSQL internal least-privilege, Nginx reverse proxy + Certbot TLS, firewall UFW, dan fail2ban.

## 1. Pemisahan Lingkungan (Development, Staging, Production)

- Gunakan kredensial, domain, database, direktori upload, akun Midtrans (Sandbox vs Production), dan seluruh kunci enkripsi yang **benar-benar terpisah** antar lingkungan.
- Jangan pernah menyalin berkas `.env` lokal atau backup produksi ke lingkungan development/staging.
- Pastikan repositori produksi dibuat bersih tanpa riwayat kredensial demo lama.

## 2. Hardening Awal Server Ubuntu 24.04

Jalankan sebagai root saat setup awal VPS:

```bash
apt-get update && apt-get upgrade -y
apt-get install -y ufw fail2ban nginx certbot python3-certbot-nginx age curl ca-certificates gnupg unattended-upgrades

# Buat user operator non-root
adduser deploy
usermod -aG sudo deploy
mkdir -p /home/deploy/.ssh
cp /root/.ssh/authorized_keys /home/deploy/.ssh/
chown -R deploy:deploy /home/deploy/.ssh
chmod 700 /home/deploy/.ssh && chmod 600 /home/deploy/.ssh/authorized_keys
```

Keraskan SSH di `/etc/ssh/sshd_config.d/99-hardening.conf`:

```text
PermitRootLogin no
PasswordAuthentication no
KbdInteractiveAuthentication no
PubkeyAuthentication yes
MaxAuthTries 3
```

Uji dan muat ulang SSH sebelum menutup sesi lama:

```bash
sshd -t && systemctl reload ssh
```

Konfigurasi Firewall UFW (hanya buka port 22, 80, 443; port 3000, 5432, 8080 tertutup dari publik):

```bash
ufw default deny incoming
ufw default allow outgoing
ufw limit 22/tcp
ufw allow 80/tcp
ufw allow 443/tcp
ufw enable
ufw status verbose
```

Aktifkan fail2ban dan update keamanan otomatis:

```bash
systemctl enable --now fail2ban
dpkg-reconfigure -plow unattended-upgrades
```

## 3. Instalasi Docker Engine & Compose Plugin

Pasang Docker resmi sesuai dokumentasi Ubuntu 24.04, lalu tambahkan user `deploy` ke grup `docker`:

```bash
usermod -aG docker deploy
```

## 4. Menyiapkan Kode, Secret, dan Database Least-Privilege

Masuk sebagai user `deploy`:

```bash
sudo mkdir -p /opt/wellness-butique /var/backups/wellness
sudo chown deploy:deploy /opt/wellness-butique /var/backups/wellness
git clone <URL_REPO_BERSIH_STUDIO> /opt/wellness-butique
cd /opt/wellness-butique

cp deploy/env/.env.production.example deploy/env/.env.production
chmod 600 deploy/env/.env.production
```

Bangkitkan kunci enkripsi baru yang unik di server (jangan dipakai ulang dari lokal):

```bash
docker compose -f deploy/compose.prod.yaml build backend frontend
docker compose -f deploy/compose.prod.yaml run --rm --no-deps backend node dist/scripts/generate-secrets.js
```

Salin hasil pembangkitan kunci acak ke `deploy/env/.env.production`, atur password kuat untuk `POSTGRES_ADMIN_PASSWORD` dan `DATABASE_URL` (user `wellness_app`), serta isi `FRONTEND_ORIGIN` dan `PUBLIC_APP_URL` dengan domain HTTPS studio.

Jalankan container PostgreSQL terlebih dahulu, setel password `wellness_app`, jalankan migrasi, dan terapkan grant least-privilege:

```bash
docker compose -f deploy/compose.prod.yaml --env-file deploy/env/.env.production up -d db

# Setel password role aplikasi wellness_app agar cocok dengan DATABASE_URL
docker compose -f deploy/compose.prod.yaml --env-file deploy/env/.env.production exec -T db \
  psql -U wellness_migrator -d wellness -c "ALTER ROLE wellness_app WITH PASSWORD '<PASSWORD_APP_KUAT>';"

# Jalankan migrasi SQL menggunakan user migrator (bukan wellness_app)
docker compose -f deploy/compose.prod.yaml --env-file deploy/env/.env.production run --rm \
  -e DATABASE_URL="postgresql://wellness_migrator:<PASSWORD_MIGRATOR>@db:5432/wellness" \
  backend node dist/scripts/migrate.js

# Terapkan izin minimal (append-only untuk audit_logs, payment_webhook_logs, user_consents)
docker compose -f deploy/compose.prod.yaml --env-file deploy/env/.env.production exec -T db \
  psql -U wellness_migrator -d wellness < deploy/db/apply-app-grants.sql

# Inisialisasi data dasar studio produksi (idempoten, tanpa akun atau data demo)
docker compose -f deploy/compose.prod.yaml --env-file deploy/env/.env.production run --rm \
  -e STUDIO_NAME="Nama Studio Asli" \
  -e STUDIO_SLUG="nama-studio" \
  -e STUDIO_ADDRESS="Alamat Lengkap Studio, Bali" \
  -e STUDIO_TIMEZONE="Asia/Makassar" \
  -e STUDIO_BOOKING_CUTOFF_MINUTES="15" \
  -e STUDIO_BOOKING_CODE_PREFIX="WEL" \
  backend node dist/scripts/init-production-studio.js
```

## 5. Provisioning Akun Superadmin Pemilik Studio

```bash
docker compose -f deploy/compose.prod.yaml --env-file deploy/env/.env.production run --rm \
  -e PROVISION_OWNER_EMAIL="owner@domainstudio.id" \
  -e PROVISION_OWNER_CONFIRM="owner@domainstudio.id" \
  -e PROVISION_OWNER_PASSWORD="<PASSWORD_SEMENTARA_MIN_16_KARAKTER>" \
  backend node dist/scripts/provision-owner.js
```

## 6. Menjalankan Aplikasi dan Verifikasi Isolasi

```bash
docker compose -f deploy/compose.prod.yaml --env-file deploy/env/.env.production up -d

# Verifikasi proses backend berjalan sebagai non-root (node)
docker compose -f deploy/compose.prod.yaml exec backend id

# Verifikasi endpoint healthcheck & inisialisasi publik hanya di loopback
curl -fsS http://127.0.0.1:3000/api/v1/healthz
curl -fsS http://127.0.0.1:3000/api/v1/public/studio
curl -fsS http://127.0.0.1:3000/api/v1/public/site > /dev/null && echo "site OK"

# Verifikasi PostgreSQL tidak membuka port di host
ss -tlnp | grep -E '5432|3000|8080'
```

## 7. Konfigurasi Nginx Reverse Proxy & Certbot HTTPS (Dua Tahap Tanpa Chicken-and-Egg)

### 7a. Aktifkan Konfigurasi Bootstrap HTTP & Terbitkan Sertifikat TLS Pertama

```bash
sudo mkdir -p /var/www/certbot
sudo cp deploy/nginx/wellness-bootstrap-http.conf /etc/nginx/sites-available/wellness-bootstrap-http.conf
sudo sed -i 's/studio.domainanda.id/DOMAIN_ASLI_STUDIO/g' /etc/nginx/sites-available/wellness-bootstrap-http.conf
sudo ln -sf /etc/nginx/sites-available/wellness-bootstrap-http.conf /etc/nginx/sites-enabled/wellness.conf
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t && sudo systemctl reload nginx

# Terbitkan sertifikat TLS Let's Encrypt melalui webroot port 80
sudo certbot certonly --webroot -w /var/www/certbot -d DOMAIN_ASLI_STUDIO
```

### 7b. Aktifkan Konfigurasi HTTPS Penuh

```bash
sudo cp deploy/nginx/wellness.conf /etc/nginx/sites-available/wellness.conf
sudo sed -i 's/studio.domainanda.id/DOMAIN_ASLI_STUDIO/g' /etc/nginx/sites-available/wellness.conf
sudo ln -sf /etc/nginx/sites-available/wellness.conf /etc/nginx/sites-enabled/wellness.conf
sudo nginx -t && sudo systemctl reload nginx

# Pastikan perpanjangan otomatis aktif
sudo certbot renew --dry-run
```

## 8. Konfigurasi Midtrans Production

1. Masuk sebagai pemilik studio (superadmin), ganti kata sandi sementara segera setelah login pertama.
2. Buka menu **Pengaturan Pembayaran**, masukkan Merchant ID, Client Key (`Mid-client-...`), dan Server Key (`Mid-server-...`) akun Midtrans Production.
3. Pada dashboard Midtrans Production, atur Notification URL ke `https://DOMAIN_ASLI_STUDIO/api/v1/webhooks/midtrans`.
4. Lakukan satu uji transaksi nyata bernilai kecil dan verifikasi webhook tercatat di `payment_webhook_logs` dengan `signature_valid = true`.

## 9. Konfigurasi Email Transaksional (SPF, DKIM, DMARC)

1. Pilih penyedia email (Resend, Postmark, atau SMTP) dan atur `MAIL_PROVIDER`, `MAIL_FROM`, `MAIL_REPLY_TO`, serta kredensial penyedia di `deploy/env/.env.production`.
2. Ikuti panduan konfigurasi DNS `SPF`, `DKIM`, dan `DMARC` serta uji deliverability di [deploy/EMAIL_SETUP.md](file:///C:/KULIAH/SEMESTER%207/Backend/wellness-butique/deploy/EMAIL_SETUP.md).
3. Muat ulang container `backend` (`docker compose -f deploy/compose.prod.yaml --env-file deploy/env/.env.production up -d backend`) lalu uji fitur **Lupa Kata Sandi** pada satu akun uji.
