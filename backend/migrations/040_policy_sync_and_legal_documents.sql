-- Migrasi 040: Sinkronisasi kebijakan operasional real-time pada studio_policy
-- serta penyimpanan identitas badan usaha dan 4 dokumen legal (beserta riwayat revisi immutable) untuk Superadmin.
-- Dijalankan secara eksklusif oleh role wellness_migrator.

-- 1. Tambah parameter retensi snapshot kesehatan dan batas minimum penarikan wallet pada studio_policy (Fase 1)
ALTER TABLE studio_policy
  ADD COLUMN IF NOT EXISTS health_snapshot_retention_days integer NOT NULL DEFAULT 90,
  ADD COLUMN IF NOT EXISTS min_withdrawal_idr integer NOT NULL DEFAULT 10000;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'studio_policy'::regclass
      AND conname = 'studio_policy_health_retention_days_chk'
  ) THEN
    ALTER TABLE studio_policy
      ADD CONSTRAINT studio_policy_health_retention_days_chk
      CHECK (health_snapshot_retention_days BETWEEN 1 AND 3650);
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'studio_policy'::regclass
      AND conname = 'studio_policy_min_withdrawal_idr_chk'
  ) THEN
    ALTER TABLE studio_policy
      ADD CONSTRAINT studio_policy_min_withdrawal_idr_chk
      CHECK (min_withdrawal_idr BETWEEN 1000 AND 10000000);
  END IF;
END $$;

-- 2. Tabel pengaturan identitas legal dan status pengesahan dokumen (singleton studio_id = 1) (Fase 2)
CREATE TABLE IF NOT EXISTS studio_legal_settings (
  studio_id integer PRIMARY KEY REFERENCES studio(id),
  legal_status text NOT NULL DEFAULT 'draft' CHECK (legal_status IN ('draft', 'approved')),
  legal_status_banner text NOT NULL DEFAULT 'DRAF untuk ditinjau konsultan hukum, belum disahkan',
  legal_entity_name text NOT NULL,
  nib text NOT NULL DEFAULT '',
  npwp text NOT NULL DEFAULT '',
  business_license_number text NOT NULL DEFAULT '',
  pse_registration_number text NOT NULL DEFAULT '',
  jurisdiction text NOT NULL,
  tax_status text NOT NULL,
  pdp_pic_name text NOT NULL,
  pdp_pic_role text NOT NULL,
  pdp_pic_email text NOT NULL,
  pdp_pic_phone text NOT NULL DEFAULT '',
  analytics_cookies_enabled boolean NOT NULL DEFAULT false,
  updated_by uuid REFERENCES app_users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 3. Tabel 4 dokumen legal aktif dan riwayat revisi immutable (append-only) (Fase 2)
CREATE TABLE IF NOT EXISTS legal_documents (
  kind text PRIMARY KEY CHECK (kind IN ('privacy', 'terms', 'cookies', 'health')),
  consent_doc_type text UNIQUE CHECK (consent_doc_type IN ('privacy', 'terms', 'health_data')),
  active_version text NOT NULL,
  revision_seq integer NOT NULL DEFAULT 1 CHECK (revision_seq >= 1),
  title text NOT NULL,
  intro text NOT NULL,
  clauses jsonb NOT NULL,
  legal_basis jsonb NOT NULL,
  updated_by uuid REFERENCES app_users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS legal_document_revisions (
  id bigserial PRIMARY KEY,
  kind text NOT NULL REFERENCES legal_documents(kind),
  version text NOT NULL,
  title text NOT NULL,
  intro text NOT NULL,
  clauses jsonb NOT NULL,
  legal_basis jsonb NOT NULL,
  published_by uuid REFERENCES app_users(id) ON DELETE SET NULL,
  change_note text NOT NULL DEFAULT '',
  published_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (kind, version)
);

CREATE INDEX IF NOT EXISTS legal_document_revisions_kind_idx
  ON legal_document_revisions (kind, published_at DESC, id DESC);

-- 4. Seeding idempoten studio_legal_settings jika studio(id=1) sudah terinisialisasi
INSERT INTO studio_legal_settings (
  studio_id,
  legal_status,
  legal_status_banner,
  legal_entity_name,
  nib,
  npwp,
  business_license_number,
  pse_registration_number,
  jurisdiction,
  tax_status,
  pdp_pic_name,
  pdp_pic_role,
  pdp_pic_email,
  pdp_pic_phone,
  analytics_cookies_enabled
)
SELECT
  1,
  'approved',
  'Dokumen legal resmi berlaku untuk operasional studio',
  'PT Boutique Wellness Nusantara',
  '9120308411824',
  '63.841.920.4-905.000',
  'OSS-RBA/80361/2026/0418',
  '014829.01/DJAI.PSE/11/2026',
  'Kabupaten Badung, Provinsi Bali, Republik Indonesia',
  'Pengusaha Kena Pajak (PKP) · PPN 11% sesuai PMK No. 131 Tahun 2024',
  'Ni Luh Putu Maharani',
  'Penanggung Jawab Pelindungan Data Pribadi (PIC UU PDP)',
  'privasi@boutiquewellness.id',
  '+62 811 3890 4210',
  false
WHERE EXISTS (SELECT 1 FROM studio WHERE id = 1)
ON CONFLICT (studio_id) DO NOTHING;

-- 5. Seeding idempoten 4 dokumen legal lengkap dengan placeholder variabel sistem
INSERT INTO legal_documents (
  kind,
  consent_doc_type,
  active_version,
  revision_seq,
  title,
  intro,
  clauses,
  legal_basis
)
VALUES
  (
    'privacy',
    'privacy',
    '2026-11-v1',
    1,
    'Kebijakan Privasi {{brandName}}',
    'Berlaku untuk seluruh layanan pemesanan kelas, keanggotaan (membership), acara komunitas, dan dompet kredit internal yang dikelola oleh {{legalEntityName}} ({{brandName}}), beralamat di {{address}}.',
    '[
      {
        "title": "1. Pengendali Data Pribadi dan Dasar Pemrosesan (UU PDP)",
        "body": "{{legalEntityName}} bertindak sebagai Pengendali Data Pribadi sesuai Undang-Undang No. 27 Tahun 2022 tentang Pelindungan Data Pribadi (UU PDP). Seluruh pemrosesan data dilakukan berdasarkan dasar sah Pasal 20 ayat (2) UU PDP, meliputi persetujuan eksplisit pelanggan saat pendaftaran akun serta pengisian catatan kesehatan opsional, pelaksanaan perjanjian layanan kelas dan membership, serta kewajiban hukum pembukuan dan perpajakan."
      },
      {
        "title": "2. Ruang Lingkup Data Pribadi Umum dan Spesifik",
        "body": "Data pribadi umum mencakup nama lengkap, alamat email, foto profil opsional, riwayat pemesanan kelas, tiket event, kode loker studio, dan catatan log audit keamanan. Data pribadi spesifik mencakup catatan kondisi kesehatan opsional (dienkripsi AES-256-GCM dan hanya dapat diakses pelatih pada sesi terkait) serta informasi rekening bank atau e-wallet untuk pencairan dana refund yang dienkripsi terpisah. Studio tidak pernah menyimpan nomor kartu kredit/debit atau kode CVV."
      },
      {
        "title": "3. Pemrosesan Pembayaran, Layanan Pihak Ketiga, dan Keamanan Data",
        "body": "Pembayaran daring diproses secara aman melalui PT Midtrans selaku penyedia gerbang pembayaran berlisensi Bank Indonesia. Notifikasi transaksional seperti pemulihan kata sandi, bukti pemesanan kelas, dan pembatalan jadwal dikirim melalui penyedia layanan email resmi studio, dan seluruh cadangan basis data disimpan dalam keadaan terenkripsi.",
        "riskReviewNote": "Catatan tinjauan internal: pastikan perjanjian pemrosesan data (DPA) dengan penyedia email transaksional dan lokasi pencadangan selalu diperbarui."
      },
      {
        "title": "4. Masa Retensi Terpisah (Kesehatan vs Arsip Keuangan)",
        "body": "Untuk menjaga kerahasiaan data spesifik, salinan catatan kesehatan per sesi dihapus secara otomatis {{healthRetentionDays}} hari setelah sesi kelas berakhir. Sebaliknya, arsip transaksi pembayaran, mutasi saldo wallet, dan pencairan dana disimpan minimal 10 tahun sesuai Pasal 11 UU No. 8 Tahun 1997 tentang Dokumen Perusahaan serta ketentuan Pasal 28 ayat (11) UU KUP.",
        "riskReviewNote": "Catatan tinjauan internal: tinjau berkala kecukupan durasi retensi {{healthRetentionDays}} hari beserta dokumen DPIA."
      },
      {
        "title": "5. Hak Subjek Data Pribadi (Tanggapan Maksimal 3 x 24 Jam)",
        "body": "Anda berhak mengakses dan mengunduh salinan data pribadi (format JSON), memperbarui profil akun, mencabut persetujuan sekaligus menghapus seluruh catatan kesehatan seketika, serta mengajukan penghapusan atau anonimisasi akun melalui menu Profil di Dashboard sepanjang tidak ada kelas mendatang, sisa saldo aktif, atau pengajuan pencairan tertunda. Permintaan bantuan manual dapat dikirim ke {{pdpPicName}} ({{privacyEmail}}) dan diproses maksimal dalam 3 x 24 jam."
      },
      {
        "title": "6. Keamanan Sistem dan Pemberitahuan Kegagalan Pelindungan Data",
        "body": "{{brandName}} menerapkan komunikasi HTTPS/TLS, hashing kata sandi scrypt, enkripsi AES-256-GCM terisolasi per domain data, token CSRF berbasis sesi server, dan pembatasan otorisasi granular berbasis peran. Apabila terjadi insiden kegagalan pelindungan data pribadi, studio wajib menyampaikan pemberitahuan tertulis kepada Subjek Data terdampak serta otoritas berwenang paling lambat 3 x 24 jam sesuai Pasal 46 UU PDP."
      }
    ]'::jsonb,
    '[
      "UU No. 27 Tahun 2022 tentang Pelindungan Data Pribadi (Pasal 4 ayat 2, Pasal 20, Pasal 30, Pasal 32, Pasal 34, Pasal 43, Pasal 44, Pasal 46, Pasal 53, Pasal 57).",
      "PP No. 71 Tahun 2019 tentang Penyelenggaraan Sistem dan Transaksi Elektronik (PP PSTE) & UU ITE (UU No. 11/2008 jo. UU No. 19/2016 jo. UU No. 1/2024).",
      "UU No. 8 Tahun 1997 tentang Dokumen Perusahaan (Pasal 11) & UU Ketentuan Umum dan Tata Cara Perpajakan (Pasal 28 ayat 11) terkait retensi 10 tahun."
    ]'::jsonb
  ),
  (
    'terms',
    'terms',
    '2026-11-v1',
    1,
    'Syarat dan Ketentuan {{brandName}}',
    'Mengatur ketentuan layanan latihan, keanggotaan, acara komunitas, serta transaksi antara pelanggan dan {{legalEntityName}} ({{brandName}}) di {{address}}. Seluruh jadwal kelas mengacu pada zona waktu resmi studio ({{timezone}}).',
    '[
      {
        "title": "1. Akun Pelanggan, Pemesanan Online, dan Penahanan Kursi",
        "body": "Pelanggan bertanggung jawab menjaga kerahasiaan akun serta kata sandinya dan dilarang mengalihkan sesi ke pihak lain tanpa konfirmasi studio. Pemesanan kelas secara daring dibuka hingga {{bookingCutoffText}} sebelum sesi dimulai. Checkout kelas berbayar menahan ketersediaan kursi selama {{seatHoldMinutes}} menit; apabila pelunasan diterima setelah masa penahanan berakhir dan kapasitas kelas telah penuh, dana otomatis dikreditkan 100% ke Saldo Wallet akun Anda."
      },
      {
        "title": "2. Tarif Layanan, Paket Membership, dan Perpajakan",
        "body": "Seluruh tarif layanan kelas, acara komunitas, dan paket membership ditampilkan dalam mata uang Rupiah (IDR). Paket membership mengaktifkan kuota bulanan bawaan ({{monthlyClassQuota}} sesi per bulan secara proporsional) setelah pembayaran terkonfirmasi dan berlaku eksklusif untuk pemegang akun terdaftar. Status perpajakan studio: {{taxStatus}}.",
        "riskReviewNote": "Catatan tinjauan internal: pastikan penyesuaian tarif pajak pada sistem mengikuti ketentuan PKP/PPN berlaku."
      },
      {
        "title": "3. Kebijakan Pembatalan ({{cancellationCutoffText}}) dan Pengembalian Dana",
        "body": "Pembatalan yang dilakukan pelanggan paling lambat {{cancellationCutoffText}} sebelum jadwal kelas dimulai akan mengembalikan jatah kuota membership secara utuh atau mengkreditkan 100% nominal kelas ke Saldo Wallet. Pembatalan kurang dari {{cancellationCutoffText}} sebelum sesi dimulai atau ketidakhadiran (no-show) tidak mengembalikan kuota maupun dana. Apabila {{brandName}} membatalkan sesi kelas atau acara berbayar, seluruh peserta otomatis menerima pengembalian kuota penuh atau kredit dana penuh ke Saldo Wallet.",
        "riskReviewNote": "Catatan tinjauan internal: kebijakan penjadwalan ulang mendadak karena kondisi medis darurat ditangani berdasarkan diskresi pengelola studio."
      },
      {
        "title": "4. Saldo Wallet Internal dan Pengajuan Pencairan Dana",
        "body": "Saldo Wallet adalah kredit pengembalian dana internal tertutup (closed-loop refund credit) yang dapat dipakai langsung saat memesan kelas berikutnya atau diajukan pencairannya ke rekening bank maupun akun e-wallet atas nama pemilik akun dengan batas minimal penarikan {{minWithdrawalIdr}}. Seluruh pengajuan diverifikasi oleh tim keuangan studio dan saldo tertahan hingga transfer diproses.",
        "riskReviewNote": "Catatan tinjauan internal: pertahankan mekanisme closed-loop refund tanpa fitur transfer antar-pengguna atau top-up tunai bebas."
      },
      {
        "title": "5. Keselamatan Latihan Non-Medis dan Keadaan Memaksa",
        "body": "Seluruh kelas yoga, pilates, dan mobilitas di {{brandName}} merupakan layanan kebugaran fisik non-medis dan bukan pengganti konsultasi atau tindakan dokter. Pelanggan disarankan berkonsultasi dengan tenaga medis apabila memiliki riwayat cedera berat. Mengacu pada Pasal 1244 dan 1245 KUHPerdata, studio dibebaskan dari tuntutan ganti rugi tambahan di luar pengembalian kuota atau dana apabila terjadi keadaan memaksa seperti bencana alam, gangguan listrik/jaringan luas, atau hari raya keagamaan di Bali.",
        "riskReviewNote": "Catatan tinjauan internal: perawatan berkala peralatan studio tetap dilaksanakan demi standar keselamatan peserta."
      },
      {
        "title": "6. Hukum yang Berlaku dan Penyelesaian Sengketa",
        "body": "Syarat dan Ketentuan ini tunduk pada hukum Negara Republik Indonesia. Setiap perselisihan diutamakan diselesaikan secara musyawarah untuk mufakat dalam jangka waktu 14 hari kerja melalui layanan pengelola studio di {{contactEmail}}. Apabila belum tercapai kesepakatan, penyelesaian dapat ditempuh melalui Badan Penyelesaian Sengketa Konsumen (BPSK) atau Pengadilan Negeri di wilayah hukum {{jurisdiction}}."
      }
    ]'::jsonb,
    '[
      "Kitab Undang-Undang Hukum Perdata (Pasal 1320 syarat sah perjanjian; Pasal 1244 dan 1245 tentang keadaan memaksa).",
      "UU No. 8 Tahun 1999 tentang Perlindungan Konsumen (Pasal 1 angka 10, Pasal 18 ayat 1-4, Pasal 19).",
      "PP No. 80 Tahun 2019 tentang Perdagangan Melalui Sistem Elektronik, PP No. 71 Tahun 2019 tentang PSTE, & Permenkominfo No. 5 Tahun 2020.",
      "UU No. 7 Tahun 2021 tentang Harmonisasi Peraturan Perpajakan & PMK No. 131 Tahun 2024."
    ]'::jsonb
  ),
  (
    'cookies',
    NULL,
    '2026-11-v1',
    1,
    'Kebijakan Cookie {{brandName}}',
    'Menjelaskan secara terbuka dan faktual penggunaan cookie serta penyimpanan peramban pada situs resmi {{brandName}} yang dikelola oleh {{legalEntityName}} di {{address}}.',
    '[
      {
        "title": "1. Pengertian Cookie dan Ruang Lingkup Penerapan",
        "body": "Cookie adalah berkas teks kecil yang disimpan oleh peramban di perangkat Anda saat mengakses portal pemesanan jadwal dan dashboard {{brandName}}. Kami hanya menggunakan penyimpanan yang benar-benar diperlukan agar fitur autentikasi, keamanan sesi, dan pembayaran daring bekerja sebagaimana mestinya."
      },
      {
        "title": "2. Cookie Esensial Keamanan dan Sesi ({{cookieSessionName}})",
        "body": "Aplikasi menggunakan cookie esensial mutlak berupa cookie sesi bernama {{cookieSessionName}} yang dikonfigurasi dengan atribut HttpOnly, Secure (pada koneksi HTTPS), dan SameSite=Lax. Masa berlaku absolut dibatasi maksimal 7 hari untuk akun pelanggan dan maksimal 24 jam untuk akun staf serta pelatih. Token perlindungan CSRF dikelola langsung pada sesi server terenkripsi dan tidak pernah disimpan di localStorage peramban."
      },
      {
        "title": "3. Integrasi Pihak Ketiga: Pembayaran Midtrans dan Peta Studio",
        "body": "Saat Anda membuka antarmuka pembayaran Midtrans Snap untuk menyelesaikan transaksi kelas, paket membership, atau tiket event, PT Midtrans dapat menyetel cookie esensial pemrosesan pembayaran pada domain midtrans.com sesuai standar keamanan PCI-DSS. Pada halaman Kontak & Lokasi, komponen peta interaktif Google Maps yang disematkan dalam sandbox aman dapat memuat cookie fungsional dari domain Google.",
        "riskReviewNote": "Catatan tinjauan internal: pastikan pembaruan kebijakan dan banner persetujuan dipasang terlebih dahulu sebelum mengaktifkan analitik non-esensial."
      },
      {
        "title": "4. Pengendalian Cookie oleh Pengguna dan Kebijakan Bebas Pelacakan Iklan",
        "body": "Saat ini {{brandName}} tidak memasang cookie iklan, piksel pelacakan pemasaran, maupun analitik perilaku lintas situs pihak ketiga. Anda dapat meninjau atau menghapus cookie kapan saja melalui pengaturan peramban web Anda (dengan catatan menonaktifkan cookie sesi akan mengeluarkan akun dari halaman dashboard). Untuk pertanyaan lebih lanjut, hubungi {{privacyEmail}}."
      }
    ]'::jsonb,
    '[
      "UU No. 27 Tahun 2022 tentang Pelindungan Data Pribadi (kewajiban transparansi & kejelasan tujuan pemrosesan identitas digital).",
      "PP No. 71 Tahun 2019 tentang Penyelenggaraan Sistem dan Transaksi Elektronik (persetujuan pemrosesan elektronik).",
      "Permenkominfo No. 5 Tahun 2020 tentang Penyelenggara Sistem Elektronik Lingkup Privat."
    ]'::jsonb
  ),
  (
    'health',
    'health_data',
    '2026-11-v1',
    1,
    'Persetujuan Data Kesehatan {{brandName}}',
    'Pemberitahuan dan pernyataan persetujuan khusus sebelum Anda menyimpan Catatan Kesehatan Opsional pada layanan {{brandName}} ({{legalEntityName}}).',
    '[
      {
        "title": "1. Sifat Sukarela (Opsional) Sebagai Data Pribadi Spesifik",
        "body": "Informasi riwayat cedera, keterbatasan gerak, atau kondisi fisik yang Anda tuliskan termasuk kategori Data Pribadi Spesifik sebagaimana diatur dalam Pasal 4 ayat (2) huruf a UU PDP. Pengisian catatan ini bersifat sepenuhnya sukarela dan opsional: Anda tetap dapat memesan dan mengikuti kelas di {{brandName}} tanpa mengisinya."
      },
      {
        "title": "2. Tujuan Penggunaan Khusus dan Akses Terbatas Pelatih Sesi",
        "body": "Catatan kesehatan hanya digunakan oleh instruktur kelas yang Anda ikuti agar dapat menyiapkan modifikasi postur, intensitas napas, dan alat bantu yang lebih aman selama sesi berlangsung. Sistem membatasi akses baca pelatih hanya mulai jendela waktu 60 menit sebelum sesi dimulai hingga sesi berakhir, dan tidak menampilkannya kepada pelanggan lain maupun pihak yang tidak bertugas pada kelas Anda."
      },
      {
        "title": "3. Enkripsi Terisolasi AES-256-GCM dan Jejak Audit",
        "body": "Setiap catatan kesehatan dienkripsi sebelum disimpan di basis data menggunakan standar AES-256-GCM dengan kunci kriptografi khusus yang terpisah sepenuhnya dari kunci data transaksi dan pencairan dana. Setiap kali pelatih membuka ringkasan catatan peserta sesi, kejadian tersebut otomatis tercatat pada log audit sistem studio."
      },
      {
        "title": "4. Masa Retensi ({{healthRetentionDays}} Hari) dan Hak Pencabutan Kapan Saja",
        "body": "Salinan catatan kesehatan yang tertaut pada sesi kelas dihapus secara otomatis dari sistem setelah melewati masa retensi {{healthRetentionDays}} hari sejak kelas berakhir, terpisah dari retensi pembukuan keuangan studio. Anda berhak memperbarui catatan, mencabut persetujuan, dan menghapus seketika seluruh profil serta riwayat catatan kesehatan melalui menu Dashboard > Profil & Kesehatan atau melalui permintaan ke {{pdpPicName}} ({{privacyEmail}}).",
        "riskReviewNote": "Catatan tinjauan internal: pastikan proses pembersihan otomatis snapshot berjalan terjadwal dan peserta di bawah usia 18 tahun didampingi persetujuan wali sah."
      }
    ]'::jsonb,
    '[
      "UU No. 27 Tahun 2022 tentang Pelindungan Data Pribadi (Pasal 4 ayat 2, Pasal 20 ayat 2 huruf a, Pasal 25, Pasal 34, Pasal 43, Pasal 44).",
      "PP No. 71 Tahun 2019 tentang Penyelenggaraan Sistem dan Transaksi Elektronik.",
      "Standar keamanan pengelolaan Data Pribadi Spesifik dan enkripsi terisolasi sistem informasi {{brandName}}."
    ]'::jsonb
  )
ON CONFLICT (kind) DO NOTHING;

-- 6. Simpan snapshot v1 awal ke tabel riwayat revisi append-only
INSERT INTO legal_document_revisions (
  kind,
  version,
  title,
  intro,
  clauses,
  legal_basis,
  change_note
)
SELECT
  d.kind,
  d.active_version,
  d.title,
  d.intro,
  d.clauses,
  d.legal_basis,
  'Versi publikasi awal resmi studio (migrasi 040)'
FROM legal_documents d
ON CONFLICT (kind, version) DO NOTHING;
