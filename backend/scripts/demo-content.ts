import { initialSiteDocument, parseSiteDocument, SiteDocument, SiteItem, SiteSection } from '../src/content/site-document';

type Media = { logo: string; hero: string; yoga: string; pilates: string; reception: string; recovery: string };
type LocalContact = { phone?: string; whatsapp?: string; mapEmbedUrl?: string };

const item = (title: string, body: string, caption = '', mediaId: string | null = null): SiteItem => ({ title, body, caption, mediaId });

function block(document: SiteDocument, page: keyof SiteDocument['pages'], type: SiteSection['type']): SiteSection {
  const found = document.pages[page].find((section) => section.type === type);
  if (!found) throw new Error(`Blok ${type} pada ${page} tidak tersedia`);
  return found;
}

export function demoDocument(media: Media, classes: Record<string, string>, packages: Record<number, string>, local: LocalContact): SiteDocument {
  const document = initialSiteDocument({
    name: 'Boutique Wellness Studio',
    description: 'Ruang berlatih untuk gerak berkesadaran, stabilitas napas, dan pemulihan.',
    address: 'Jimbaran, Badung, Bali',
    logoMediaId: media.logo,
    heroMediaId: media.hero,
    galleryMediaIds: [media.yoga, media.pilates, media.reception, media.recovery],
  });
  document.contact = {
    phone: local.phone ?? '',
    whatsapp: local.whatsapp ?? '',
    email: 'halo@wellness.example.test',
    hours: 'Senin - Jumat 06.30 - 20.00 · Sabtu - Minggu 07.00 - 17.00',
    mapEmbedUrl:
      local.mapEmbedUrl ??
      'https://www.google.com/maps/embed?origin=mfe&pb=!1m2!2m1!1sJl.+Pantai+Berawa,+Tibubeneng,+Badung,+Bali',
    socialLinks: [],
  };
  document.footer.tagline = 'Ruang latihan kecil dan terarah untuk kesehatan harian Anda.';

  const hero = block(document, 'home', 'hero');
  hero.title = 'Temukan ruang untuk kembali seimbang.';
  hero.body = 'Kelas yoga, pilates, dan mobilitas dalam kelompok kecil.';
  hero.label = 'Jelajahi kelas';
  hero.link = '/jadwal';
  const sessions = block(document, 'home', 'sessions');
  sessions.title = 'Jadwal kelas terdekat';
  sessions.body = '';
  sessions.featuredClassTypeIds = [classes['Gentle Flow'], classes['Pilates Foundation']];
  const plans = block(document, 'home', 'packages');
  plans.title = 'Paket membership';
  plans.body = 'Pilih durasi berlatih dengan akses penuh ke seluruh tingkat kelas.';
  plans.featuredPackageOptionIds = [packages[1], packages[3], packages[6]];
  const features = block(document, 'home', 'features');
  features.title = 'Dirancang untuk ritme latihan yang konsisten';
  features.body = '';
  features.items = [
    item('Kapasitas terukur', 'Jumlah peserta dibatasi agar setiap sesi lebih fokus dan tenang.'),
    item('Progresi bertahap', 'Mulai dari level dasar hingga kelas lanjutan sesuai kesiapan.'),
    item('Transparansi kuota', 'Ketersediaan kursi, pelatih, dan tarif tampil langsung pada sistem.'),
  ];
  const gallery = block(document, 'home', 'gallery');
  gallery.title = 'Suasana studio';
  gallery.body = '';
  const testimonials = block(document, 'home', 'testimonials');
  testimonials.title = 'Pengalaman peserta';
  testimonials.body = '';
  testimonials.items = [
    item('Ayu Lestari', 'Kapasitas kelas langsung terlihat sebelum pesan, sehingga nyaman untuk pemula.', 'Member'),
    item('Dimas Saputra', 'Jadwal mudah disesuaikan dan seluruh riwayat booking tercatat rapi.', 'Member'),
  ];
  const homeFaq = block(document, 'home', 'faq');
  homeFaq.title = 'Pertanyaan umum';
  homeFaq.items = [
    item('Apakah saya harus menjadi member?', 'Tidak. Pelanggan tanpa paket dapat memesan kelas pemula secara satuan.'),
    item('Apa yang perlu disiapkan untuk kelas pertama?', 'Gunakan pakaian olahraga yang nyaman dan datang beberapa menit lebih awal.'),
    item('Bagaimana jika rencana saya berubah?', 'Pembatalan sebelum batas waktu studio mengembalikan kuota atau saldo akun Anda.'),
  ];
  const homeCta = block(document, 'home', 'cta');
  homeCta.title = 'Siap mengikuti sesi berikutnya?';
  homeCta.body = 'Pilih waktu latihan yang paling sesuai dengan jadwal Anda.';
  homeCta.label = 'Lihat jadwal';
  homeCta.link = '/jadwal';

  const scheduleHero = block(document, 'schedule', 'hero');
  scheduleHero.title = 'Jadwal kelas studio';
  scheduleHero.body = 'Filter kategori dan tanggal untuk memesan kursi yang tersedia.';
  const scheduleList = block(document, 'schedule', 'sessions');
  scheduleList.title = 'Pilih tanggal dan sesi';
  scheduleList.body = '';
  scheduleList.featuredClassTypeIds = [classes['Gentle Flow'], classes['Pilates Foundation']];
  const scheduleCta = block(document, 'schedule', 'cta');
  scheduleCta.title = 'Berlatih lebih rutin setiap bulan';
  scheduleCta.body = 'Dapatkan jatah kelas bulanan serta akses tingkat lanjutan.';
  scheduleCta.label = 'Lihat membership';
  scheduleCta.link = '/membership';

  const membershipHero = block(document, 'membership', 'hero');
  membershipHero.title = 'Keanggotaan yang menyesuaikan jadwal Anda.';
  membershipHero.body = 'Satu keanggotaan dengan kuota kelas bulanan dan akses seluruh tingkat latihan.';
  const membershipPlans = block(document, 'membership', 'packages');
  membershipPlans.title = 'Pilihan durasi paket';
  membershipPlans.body = '';
  membershipPlans.featuredPackageOptionIds = [packages[3]];
  const membershipFeatures = block(document, 'membership', 'features');
  membershipFeatures.title = 'Manfaat keanggotaan';
  membershipFeatures.items = [
    item('Akses semua tingkat', 'Terbuka untuk kelas pemula serta seluruh kelas tingkat lanjutan.'),
    item('Kuota per bulan kalender', 'Dihitung otomatis mengikuti jumlah hari aktif tiap bulan berjalan.'),
    item('Tetap fleksibel', 'Setelah kuota habis, kelas tetap dapat dipesan secara satuan.'),
  ];
  const membershipFaq = block(document, 'membership', 'faq');
  membershipFaq.title = 'Pertanyaan tentang membership';
  membershipFaq.items = [
    item('Apakah paket diperpanjang otomatis?', 'Tidak. Perpanjangan dilakukan manual melalui dashboard akun.'),
    item('Kapan kuota kelas dihitung?', 'Kuota mengikuti bulan kalender tempat sesi kelas berlangsung.'),
    item('Bagaimana perhitungan di bulan pertama?', 'Diaktifkan di tengah bulan akan dihitung proporsional hari aktif.'),
  ];
  const membershipCta = block(document, 'membership', 'cta');
  membershipCta.title = 'Lihat sesi terdekat';
  membershipCta.label = 'Buka jadwal';
  membershipCta.link = '/jadwal';

  const contactHero = block(document, 'contact', 'hero');
  contactHero.title = 'Lokasi dan informasi studio.';
  contactHero.body = 'Hubungi kami untuk bantuan jadwal, kelas komunitas, atau layanan keanggotaan.';
  const contact = block(document, 'contact', 'contact');
  contact.title = 'Kunjungi studio';
  contact.body = '';
  const contactFaq = block(document, 'contact', 'faq');
  contactFaq.title = 'Bantuan singkat';
  contactFaq.items = [
    item('Bagaimana cara melakukan booking?', 'Buat akun atau masuk, buka Jadwal, lalu pilih sesi yang masih tersedia.'),
    item('Apakah pembayaran langsung di halaman studio?', 'Untuk transaksi berbayar, Anda diarahkan ke halaman pembayaran Midtrans Sandbox pada lingkungan demonstrasi ini.'),
  ];

  return parseSiteDocument(document);
}
