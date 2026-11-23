import { Db } from '../src/shared/db';
import { initialSiteDocument } from '../src/content/site-document';
import { normalizeBookingCodePrefix } from '../src/shared/studio-settings.service';

export type StudioInitConfig = {
  name: string;
  slug: string;
  description: string;
  address: string;
  timezone: string;
  bookingCutoffMinutes: number;
  cancellationCutoffMinutes: number;
  bookingCodePrefix: string;
};

function assertValidTimezone(tz: string): string {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz }).format(new Date());
    return tz;
  } catch {
    throw new Error(`STUDIO_TIMEZONE tidak valid: '${tz}'`);
  }
}

/** Membaca dan memvalidasi parameter inisialisasi studio produksi bersih (tanpa data demo). */
export function parseStudioInitConfig(env: NodeJS.ProcessEnv = process.env): StudioInitConfig {
  const name = (env.STUDIO_NAME?.trim() || 'Wellness Studio').slice(0, 120);
  if (name.length < 2) {
    throw new Error('STUDIO_NAME minimal 2 karakter');
  }
  const slug = (env.STUDIO_SLUG?.trim().toLowerCase() || 'wellness-studio').slice(0, 80);
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    throw new Error('STUDIO_SLUG hanya boleh huruf kecil, angka, dan tanda hubung (-)');
  }
  const description = (
    env.STUDIO_DESCRIPTION?.trim() ||
    'Ruang gerak, pemulihan, dan keselarasan tubuh untuk latihan harian Anda.'
  ).slice(0, 3000);
  const address = (env.STUDIO_ADDRESS?.trim() || 'Bali, Indonesia').slice(0, 500);
  const timezone = assertValidTimezone(env.STUDIO_TIMEZONE?.trim() || 'Asia/Makassar');

  const rawCutoff = env.STUDIO_BOOKING_CUTOFF_MINUTES?.trim();
  const bookingCutoffMinutes = rawCutoff === undefined || rawCutoff === '' ? 30 : Number(rawCutoff);
  if (!Number.isInteger(bookingCutoffMinutes) || bookingCutoffMinutes < 0 || bookingCutoffMinutes > 10080) {
    throw new Error('STUDIO_BOOKING_CUTOFF_MINUTES harus bilangan bulat 0 sampai 10080');
  }

  const rawCancelCutoff = env.STUDIO_CANCELLATION_CUTOFF_MINUTES?.trim();
  const cancellationCutoffMinutes =
    rawCancelCutoff === undefined || rawCancelCutoff === '' ? 60 : Number(rawCancelCutoff);
  if (
    !Number.isInteger(cancellationCutoffMinutes) ||
    cancellationCutoffMinutes < 0 ||
    cancellationCutoffMinutes > 10080
  ) {
    throw new Error('STUDIO_CANCELLATION_CUTOFF_MINUTES harus bilangan bulat 0 sampai 10080');
  }

  const bookingCodePrefix = normalizeBookingCodePrefix(env.STUDIO_BOOKING_CODE_PREFIX?.trim() || 'WEL');

  return {
    name,
    slug,
    description,
    address,
    timezone,
    bookingCutoffMinutes,
    cancellationCutoffMinutes,
    bookingCodePrefix,
  };
}

/**
 * Menginisialisasi baris minimum produksi (`studio`, `studio_policy`, `site_content`) secara idempoten.
 * Aman dijalankan berulang tanpa menimpa pengaturan studio yang sudah ada dan tanpa menyisipkan data demo.
 */
export async function initProductionStudio(
  db: Pick<Db, 'transaction'>,
  config: StudioInitConfig,
): Promise<{ studioCreated: boolean; policyCreated: boolean; siteCreated: boolean }> {
  return db.transaction(async (client) => {
    const studioRes = await client.query<{ id: number }>(
      `INSERT INTO studio (id, name, slug, description, address, timezone, hero_title, hero_subtitle, booking_code_prefix)
       VALUES (1, $1, $2, $3, $4, $5, $1, $3, $6)
       ON CONFLICT (id) DO NOTHING
       RETURNING id`,
      [config.name, config.slug, config.description, config.address, config.timezone, config.bookingCodePrefix],
    );

    const policyRes = await client.query<{ studio_id: number }>(
      `INSERT INTO studio_policy (studio_id, booking_cutoff_minutes, cancellation_cutoff_minutes)
       VALUES (1, $1, $2)
       ON CONFLICT (studio_id) DO NOTHING
       RETURNING studio_id`,
      [config.bookingCutoffMinutes, config.cancellationCutoffMinutes],
    );

    const existingStudio = await client.query<{
      name: string;
      description: string;
      address: string;
      hero_title: string;
      hero_subtitle: string;
      logo_media_id: string | null;
      hero_media_id: string | null;
    }>(
      'SELECT name, description, address, hero_title, hero_subtitle, logo_media_id, hero_media_id FROM studio WHERE id = 1',
    );
    const row = existingStudio.rows[0];
    const initialDoc = initialSiteDocument({
      name: row.name,
      description: row.description,
      address: row.address,
      logoMediaId: row.logo_media_id,
      heroMediaId: row.hero_media_id,
      galleryMediaIds: [],
    });
    initialDoc.pages.home[0].title = row.hero_title || row.name;
    initialDoc.pages.home[0].body = row.hero_subtitle || row.description;

    const siteRes = await client.query<{ studio_id: number }>(
      `INSERT INTO site_content (studio_id, draft, published)
       VALUES (1, $1, $1)
       ON CONFLICT (studio_id) DO NOTHING
       RETURNING studio_id`,
      [initialDoc],
    );

    await client.query(
      `INSERT INTO studio_legal_settings (
         studio_id, legal_status, legal_status_banner, legal_entity_name,
         nib, npwp, business_license_number, pse_registration_number,
         jurisdiction, tax_status, pdp_pic_name, pdp_pic_role, pdp_pic_email, pdp_pic_phone, analytics_cookies_enabled
       )
       VALUES (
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
       )
       ON CONFLICT (studio_id) DO NOTHING`,
    );

    return {
      studioCreated: (studioRes.rowCount ?? 0) > 0,
      policyCreated: (policyRes.rowCount ?? 0) > 0,
      siteCreated: (siteRes.rowCount ?? 0) > 0,
    };
  });
}

async function main(): Promise<void> {
  const config = parseStudioInitConfig(process.env);
  const db = new Db();
  try {
    const result = await initProductionStudio(db, config);
    process.stdout.write(
      `Inisialisasi studio produksi selesai (studio=${result.studioCreated ? 'dibuat' : 'sudah ada'}, policy=${result.policyCreated ? 'dibuat' : 'sudah ada'}, site=${result.siteCreated ? 'dibuat' : 'sudah ada'}, timezone=${config.timezone}, bookingCutoff=${config.bookingCutoffMinutes}m).\n`,
    );
  } finally {
    await db.onModuleDestroy();
  }
}

if (require.main === module) {
  void main().catch((error: unknown) => {
    const message = error instanceof Error ? error.message : 'Kesalahan tidak diketahui';
    process.stderr.write(`Inisialisasi studio produksi gagal: ${message}\n`);
    process.exitCode = 1;
  });
}
