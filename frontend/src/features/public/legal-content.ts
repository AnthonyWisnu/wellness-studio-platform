import { STUDIO_PROFILE } from '../../config/studio-profile'
import type { Studio } from '../../shared/api'
import { formatDurationMinutes, money } from '../../shared/format'

export type LegalDocumentKind = 'privacy' | 'terms' | 'cookies' | 'health'

export type LegalClause = {
  title: string
  body: string
  riskReviewNote?: string
}

export type LegalDocumentView = {
  title: string
  eyebrow: string
  intro: string
  clauses: LegalClause[]
  legalBasis: string[]
}

const RISK_NOTE_PREFIX = 'Wajib ditinjau konsultan hukum atau pajak: '

export function getLegalDocumentView(
  kind: LegalDocumentKind,
  overrides: { studioName?: string; studioAddress?: string; contactEmail?: string; studio?: Studio | null },
): LegalDocumentView {
  const brand = overrides.studioName?.trim() || overrides.studio?.name?.trim() || STUDIO_PROFILE.brandName
  const entity = STUDIO_PROFILE.legalEntityName
  const address = overrides.studioAddress?.trim() || overrides.studio?.address?.trim() || STUDIO_PROFILE.businessAddress
  const privacyEmail = STUDIO_PROFILE.pdpPicEmail || overrides.contactEmail || STUDIO_PROFILE.contactEmail
  const timezone = overrides.studio?.timezone || STUDIO_PROFILE.timezone
  const seatHoldMinutes = overrides.studio?.seatHoldMinutes ?? STUDIO_PROFILE.rates.seatHoldMinutes
  const bookingCutoffMinutes = overrides.studio?.bookingCutoffMinutes ?? STUDIO_PROFILE.rates.bookingCutoffMinutes
  const cancellationCutoffMinutes =
    overrides.studio?.cancellationCutoffMinutes ?? STUDIO_PROFILE.rates.freeCancelHours * 60
  const minWithdrawalIdr = overrides.studio?.minWithdrawalIdr ?? STUDIO_PROFILE.rates.minWithdrawalIdr
  const healthRetentionDays = overrides.studio?.healthRetentionDays ?? STUDIO_PROFILE.rates.healthRetentionDays
  const bookingCutoffText = formatDurationMinutes(bookingCutoffMinutes)
  const cancellationWindowText = formatDurationMinutes(cancellationCutoffMinutes)
  const minWithdrawalFormatted = money(minWithdrawalIdr)

  if (kind === 'privacy') {
    return {
      title: `Kebijakan Privasi ${brand}`,
      eyebrow: `KEBIJAKAN PRIVASI · VERSI ${STUDIO_PROFILE.legalVersion.toUpperCase()}`,
      intro: `Berlaku untuk layanan pemesanan kelas, membership, event komunitas, dan dompet kredit internal ${brand} (${entity}), beralamat di ${address}.`,
      clauses: [
        {
          title: '1. Pengendali Data dan Dasar Pemrosesan (UU PDP)',
          body: `${entity} bertindak sebagai Pengendali Data Pribadi. Pemrosesan dilakukan berdasarkan dasar sah Pasal 20 ayat (2) UU No. 27 Tahun 2022: persetujuan eksplisit saat pendaftaran dan pengisian catatan kesehatan, pelaksanaan perjanjian layanan kelas/membership/event, serta kewajiban hukum pembukuan dan perpajakan.`,
        },
        {
          title: '2. Data Pribadi Umum dan Data Pribadi Spesifik',
          body: 'Data umum meliputi nama lengkap, email, foto profil opsional, riwayat pemesanan, kode QR, loker, dan log audit keamanan. Data spesifik meliputi catatan kesehatan opsional (dienkripsi AES-256-GCM dan hanya dibaca pelatih sesi terkait) serta data rekening/e-wallet pencairan saldo (dienkripsi dengan kunci terpisah). Kami tidak pernah menyimpan nomor kartu kredit/debit atau CVV.',
        },
        {
          title: '3. Pihak Ketiga, Pembayaran, dan Transfer Data',
          body: 'Pembayaran diproses oleh PT Midtrans sebagai gerbang pembayaran berlisensi. Email transaksional (lupa sandi, konfirmasi booking, pembatalan kelas oleh studio) dikirim melalui penyedia email resmi pilihan studio, dan cadangan basis data disimpan dalam kondisi terenkripsi.',
          riskReviewNote: `${RISK_NOTE_PREFIX}pastikan kepatuhan transfer data lintas batas apabila penyedia email transaksional atau lokasi backup offsite berada di luar wilayah Republik Indonesia.`,
        },
        {
          title: '4. Masa Retensi Terpisah (Kesehatan vs Keuangan)',
          body: `Snapshot catatan kesehatan per sesi dihapus otomatis setelah ${healthRetentionDays} hari sejak sesi selesai. Sebaliknya, arsip transaksi pembayaran, mutasi saldo wallet, dan penarikan dana disimpan minimal 10 tahun sesuai Pasal 11 UU No. 8 Tahun 1997 tentang Dokumen Perusahaan dan Pasal 28 ayat (11) UU KUP.`,
          riskReviewNote: `${RISK_NOTE_PREFIX}verifikasi kewajiban DPIA (Pasal 34 UU PDP), penunjukan PPDP/DPO formal (Pasal 53 UU PDP), dan kesesuaian durasi retensi ${healthRetentionDays} hari untuk data kesehatan.`,
        },
        {
          title: '5. Hak Subjek Data Pribadi (Target 3 x 24 Jam)',
          body: `Anda berhak mengakses/mengunduh salinan data (JSON), memperbaiki profil, mencabut persetujuan dan menghapus catatan kesehatan kapan saja, atau mengajukan penghapusan dan anonimisasi akun melalui menu Profil di Dashboard (bila tidak ada kelas mendatang, saldo tersisa, atau pencairan pending). Permintaan manual dapat dikirim ke ${STUDIO_PROFILE.pdpPicName} (${privacyEmail}) dengan target tanggapan maksimal 3 x 24 jam.`,
        },
        {
          title: '6. Keamanan dan Pemberitahuan Kebocoran Data',
          body: 'Sistem menerapkan HTTPS, hashing sandi scrypt, enkripsi AES-256-GCM per domain data, proteksi CSRF, dan pembatasan peran. Bila terjadi kegagalan pelindungan data pribadi, studio wajib menyampaikan pemberitahuan tertulis kepada Subjek Data terdampak dan otoritas berwenang paling lambat 3 x 24 jam sesuai Pasal 46 UU PDP.',
        },
      ],
      legalBasis: [
        'UU No. 27 Tahun 2022 tentang Pelindungan Data Pribadi (Pasal 4 ayat 2, Pasal 20, Pasal 30, Pasal 32, Pasal 34, Pasal 43, Pasal 44, Pasal 46, Pasal 53, Pasal 57).',
        'PP No. 71 Tahun 2019 tentang Penyelenggaraan Sistem dan Transaksi Elektronik (PP PSTE) & UU ITE (UU No. 11/2008 jo. UU No. 19/2016 jo. UU No. 1/2024).',
        'UU No. 8 Tahun 1997 tentang Dokumen Perusahaan (Pasal 11) & UU KUP (Pasal 28 ayat 11) untuk retensi 10 tahun.',
        'Peraturan pelaksana UU PDP terkait DPIA, transfer lintas batas, dan pelaporan otoritas PDP (perlu verifikasi konsultan hukum).',
      ],
    }
  }

  if (kind === 'terms') {
    return {
      title: `Syarat dan Ketentuan ${brand}`,
      eyebrow: `SYARAT & KETENTUAN · VERSI ${STUDIO_PROFILE.legalVersion.toUpperCase()}`,
      intro: `Mengatur hubungan layanan antara pelanggan dan ${entity} (${brand}) di ${address}. Seluruh jadwal mengacu pada zona waktu resmi studio (${timezone}).`,
      clauses: [
        {
          title: '1. Akun, Pemesanan Online, dan Penahanan Kursi',
          body: `Pelanggan wajib menjaga kerahasiaan akun dan kata sandi. Pada tahap awal, pemesanan dilakukan secara daring hingga ${bookingCutoffText} sebelum kelas dimulai. Checkout kelas berbayar menahan kursi selama ${seatHoldMinutes} menit. Jika pelunasan masuk setelah kursi dilepas dan kelas penuh, dana otomatis dikreditkan ke Saldo Wallet akun Anda.`,
        },
        {
          title: '2. Tarif, Paket Membership, dan Perpajakan',
          body: `Seluruh harga ditampilkan dalam Rupiah (IDR). Paket membership mengaktifkan kuota bulanan proporsional setelah lunas dan tidak dapat dipindahtangankan. Status pajak acuan konfigurasi: ${STUDIO_PROFILE.taxStatus}.`,
          riskReviewNote: `${RISK_NOTE_PREFIX}tetapkan status PKP/PPN (ambang omzet Rp 4,8 miliar/tahun UU HPP No. 7/2021 & PMK 131/2024), pajak daerah setempat, pembebanan biaya MDR Midtrans, dan pencatatan paket diterima di muka.`,
        },
        {
          title: `3. Kebijakan Pembatalan ${cancellationWindowText} dan Pengembalian Dana`,
          body: `Pembatalan oleh pelanggan minimal ${cancellationWindowText} sebelum kelas mengembalikan kuota penuh atau mengkreditkan 100% dana ke Saldo Wallet. Pembatalan kurang dari ${cancellationWindowText} atau ketidakhadiran (no-show) tidak mengembalikan kuota atau dana. Apabila studio membatalkan kelas atau event berbayar, seluruh peserta otomatis menerima pengembalian kuota atau kredit penuh ke Saldo Wallet.`,
          riskReviewNote: `${RISK_NOTE_PREFIX}rumusan penolakan refund < ${cancellationWindowText} wajib ditinjau terhadap larangan klausula baku Pasal 18 ayat (1) huruf c dan ayat (3) UU No. 8 Tahun 1999 tentang Perlindungan Konsumen, termasuk pertimbangan pengecualian darurat medis atau reschedule.`,
        },
        {
          title: '4. Saldo Wallet Internal dan Pencairan Dana',
          body: `Saldo Wallet merupakan kredit pengembalian dana internal tertutup (closed-loop) yang dapat dipakai memesan kelas satuan atau diajukan pencairannya ke rekening bank/e-wallet atas nama pemilik akun minimal ${minWithdrawalFormatted}, diverifikasi tim keuangan studio.`,
          riskReviewNote: `${RISK_NOTE_PREFIX}pastikan Saldo Wallet murni bersifat closed-loop refund credit (bukan uang elektronik berizin Bank Indonesia), tetapkan SLA hari kerja pencairan, biaya transfer antarbank, dan perlakuan dana mengendap.`,
        },
        {
          title: '5. Keselamatan Aktivitas Fisik, Non-Medis, dan Keadaan Memaksa',
          body: 'Kelas yoga, pilates, dan pemulihan adalah layanan kebugaran non-medis dan bukan pengganti saran dokter. Mengacu pada Pasal 1244-1245 KUHPerdata, studio dibebaskan dari tuntutan ganti rugi tambahan di luar pengembalian kuota/dana apabila terjadi keadaan memaksa (bencana alam, pemadaman luas, hari raya Nyepi).',
          riskReviewNote: `${RISK_NOTE_PREFIX}batas tanggung jawab tidak boleh menghilangkan tanggung jawab hukum studio atas kelalaian berat atau peralatan rusak sesuai Pasal 18 ayat (1) huruf a dan Pasal 19 UU Perlindungan Konsumen.`,
        },
        {
          title: '6. Hukum yang Berlaku dan Penyelesaian Sengketa',
          body: `Syarat dan Ketentuan ini tunduk pada hukum Republik Indonesia. Sengketa diutamakan diselesaikan secara musyawarah dalam 14 hari kerja melalui ${overrides.contactEmail || STUDIO_PROFILE.contactEmail}, atau melalui BPSK / Pengadilan Negeri di wilayah hukum ${STUDIO_PROFILE.jurisdiction} (perlu verifikasi pilihan forum).`,
        },
      ],
      legalBasis: [
        'KUHPerdata (Pasal 1320 syarat sah perjanjian; Pasal 1244 & 1245 keadaan memaksa).',
        'UU No. 8 Tahun 1999 tentang Perlindungan Konsumen (Pasal 1 angka 10, Pasal 18 ayat 1-4, Pasal 19).',
        'PP No. 80 Tahun 2019 tentang PMSE, PP No. 71 Tahun 2019 tentang PSTE, & Permenkominfo No. 5 Tahun 2020 tentang PSE Lingkup Privat.',
        'UU No. 7 Tahun 2021 (UU HPP) & PMK No. 131 Tahun 2024 terkait PPN/PKP (penerapan spesifik & pajak daerah perlu verifikasi konsultan pajak).',
      ],
    }
  }

  if (kind === 'cookies') {
    return {
      title: `Kebijakan Cookie ${brand}`,
      eyebrow: `KEBIJAKAN COOKIE · VERSI ${STUDIO_PROFILE.legalVersion.toUpperCase()}`,
      intro: `Menjelaskan secara faktual penggunaan cookie dan penyimpanan peramban pada situs web ${brand}.`,
      clauses: [
        {
          title: '1. Cookie Esensial Keamanan dan Sesi',
          body: 'Situs ini hanya memakai cookie esensial yang mutlak dibutuhkan agar login dan transaksi berjalan aman: (a) cookie sesi wellness.sid berflag HttpOnly, Secure, SameSite=Lax (maksimal 7 hari untuk pelanggan, 24 jam untuk staf), dan (b) proteksi CSRF di sesi server (tidak disimpan di localStorage).',
        },
        {
          title: '2. Cookie Pihak Ketiga Pembayaran dan Peta',
          body: 'Ketika Anda membuka layar pembayaran Midtrans Snap, PT Midtrans dapat menyetel cookie esensial pembayaran pada domain midtrans.com. Pada halaman Kontak, embed peta Google Maps (bila diaktifkan) dapat memuat cookie dari domain Google.',
          riskReviewNote: `${RISK_NOTE_PREFIX}verifikasi kebutuhan banner pemberitahuan cookie apabila embed Google Maps aktif atau bila kelak studio menambahkan Google Analytics / Meta Pixel.`,
        },
        {
          title: '3. Tidak Ada Pelacakan Iklan',
          body: 'Saat ini aplikasi tidak memasang cookie iklan, piksel pemasaran, atau analitik perilaku pihak ketiga. Jika fitur analitik/iklan ditambahkan di masa depan, kebijakan ini akan diperbarui dan banner persetujuan opt-in akan dipasang terlebih dahulu.',
        },
      ],
      legalBasis: [
        'UU No. 27 Tahun 2022 tentang Pelindungan Data Pribadi (transparansi & persetujuan eksplisit data identifikasi digital).',
        'PP No. 71 Tahun 2019 tentang Penyelenggaraan Sistem dan Transaksi Elektronik (persetujuan elektronik opt-in).',
        'Pedoman teknis resmi klasifikasi cookie esensial vs non-esensial di Indonesia (perlu verifikasi konsultan hukum).',
      ],
    }
  }

  return {
    title: `Persetujuan Data Kesehatan ${brand}`,
    eyebrow: `DATA PRIBADI SPESIFIK · VERSI ${STUDIO_PROFILE.legalVersion.toUpperCase()}`,
    intro: `Pemberitahuan khusus sebelum Anda mengisi Catatan Kesehatan Opsional pada layanan ${brand} (${entity}).`,
    clauses: [
      {
        title: '1. Sukarela (Opsional) dan Tujuan Terbatas',
        body: 'Data kesehatan merupakan Data Pribadi Spesifik menurut Pasal 4 ayat (2) UU PDP. Pengisiannya bersifat sepenuhnya opsional dan hanya dipakai agar instruktur kelas yang Anda ikuti dapat menyesuaikan postur serta keamanan latihan non-medis.',
      },
      {
        title: '2. Enkripsi dan Akses Terbatas dengan Jejak Audit',
        body: 'Catatan kesehatan dienkripsi AES-256-GCM menggunakan kunci khusus yang terpisah dari data pembayaran. Hanya instruktur yang mengajar sesi Anda yang dapat melihat salinan catatan pada saat kelas berlangsung, dan setiap akses tercatat otomatis pada log audit sistem.',
      },
      {
        title: '3. Masa Retensi dan Hak Pencabutan Kapan Saja',
        body: `Salinan catatan kesehatan pada riwayat sesi dihapus otomatis setelah ${healthRetentionDays} hari sejak kelas berakhir. Anda dapat mengubah, mencabut persetujuan, dan menghapus seluruh data kesehatan seketika melalui menu Dashboard > Profil > Catatan Kesehatan.`,
        riskReviewNote: `${RISK_NOTE_PREFIX}verifikasi kewajiban penyusunan DPIA (Pasal 34 UU PDP), aturan persetujuan orang tua/wali bila menerima peserta di bawah 18 tahun, dan kecukupan periode retensi ${healthRetentionDays} hari.`,
      },
    ],
    legalBasis: [
      'UU No. 27 Tahun 2022 tentang Pelindungan Data Pribadi (Pasal 4 ayat 2, Pasal 20 ayat 2 huruf a, Pasal 34, Pasal 43, Pasal 44).',
      'PP No. 71 Tahun 2019 tentang Penyelenggaraan Sistem dan Transaksi Elektronik.',
      'Aturan pelaksana UU PDP terkait format persetujuan data kesehatan & data anak (perlu verifikasi konsultan hukum).',
    ],
  }
}
