import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const repoRoot = join(process.cwd(), '..');

const REQUIRED_LEGAL_DOCS = [
  '01_KEBIJAKAN_PRIVASI.md',
  '02_SYARAT_DAN_KETENTUAN.md',
  '03_PERSETUJUAN_DATA_KESEHATAN.md',
  '04_KEBIJAKAN_COOKIE.md',
  '05_PERJANJIAN_PEMROSESAN_DATA_DPA.md',
  '06_PERJANJIAN_LISENSI_DAN_SLA_PENGEMBANG.md',
  '07_PROSEDUR_PENANGANAN_KEBOCORAN_DATA.md',
  '08_FORMULIR_HAK_SUBJEK_DATA.md',
  '09_PERNYATAAN_RISIKO_FISIK_NON_MEDIS.md',
  '10_KEBIJAKAN_RETENSI_DAN_PENGUNGKAPAN_BIAYA.md',
];

test('GL-10: 10 draf hukum Indonesia lengkap, berstatus draf, memiliki dasar hukum, dan menandai klausul berisiko', () => {
  const legalDir = join(repoRoot, 'docs', '06_go_live', 'legal');
  assert.equal(existsSync(join(legalDir, 'README.md')), true);

  let riskFlagCount = 0;
  for (const filename of REQUIRED_LEGAL_DOCS) {
    const filePath = join(legalDir, filename);
    assert.equal(existsSync(filePath), true, `Dokumen hukum wajib tidak ditemukan: ${filename}`);
    const content = readFileSync(filePath, 'utf8');
    assert.match(
      content,
      /DRAF untuk ditinjau konsultan hukum, belum disahkan/i,
      `${filename} wajib memuat penanda status DRAF`,
    );
    assert.match(content, /## Daftar Dasar Hukum dan Rujukan/, `${filename} wajib memuat Daftar Dasar Hukum`);
    if (/wajib ditinjau konsultan hukum atau pajak/i.test(content)) {
      riskFlagCount += 1;
    }
  }
  assert.ok(riskFlagCount >= 6, 'Minimal 6 dokumen hukum harus menandai klausul berisiko untuk tinjauan konsultan');
});

test('GL-10: berkas konfigurasi studio tunggal menandai setiap nilai contoh tanpa nomor identitas resmi palsu', () => {
  const profilePath = join(repoRoot, 'frontend', 'src', 'config', 'studio-profile.json');
  const raw = readFileSync(profilePath, 'utf8');
  const parsed = JSON.parse(raw) as {
    contentStatus: string;
    legalStatus: string;
    studio: Record<string, { value: string; status: string }>;
  };

  assert.equal(parsed.contentStatus, 'demo');
  assert.equal(parsed.legalStatus, 'draft');
  for (const [key, field] of Object.entries(parsed.studio)) {
    assert.equal(
      field.status,
      'CONTOH, GANTI DENGAN DATA STUDIO',
      `Field studio.${key} wajib bertanda CONTOH, GANTI DENGAN DATA STUDIO`,
    );
  }
  // NIB dan NPWP tidak boleh menyerupai deret angka identitas resmi sungguhan (13-16 digit)
  assert.doesNotMatch(parsed.studio.nib.value, /\b\d{13,16}\b/);
  assert.doesNotMatch(parsed.studio.npwp.value, /\b\d{2}\.\d{3}\.\d{3}\.\d-\d{3}\.\d{3}\b/);
  assert.match(parsed.studio.nib.value, /CONTOH-/);
  assert.match(parsed.studio.npwp.value, /CONTOH-/);
});

test('GL-11: seluruh 10 pasangan aset gambar baru <= 200 KB (WebP + fallback), bebas wajah, dan tercatat di ASSETS_REGISTER.md', () => {
  const manifestPath = join(repoRoot, 'frontend', 'src', 'config', 'assets-manifest.json');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as {
    maxFileSizeBytes: number;
    assets: Array<{
      id: string;
      webp: string;
      fallback: string;
      alt: string;
      containsRecognizableFace: boolean;
      status: string;
    }>;
  };
  assert.equal(manifest.assets.length, 10);
  assert.equal(manifest.maxFileSizeBytes, 204800);

  const registerDoc = readFileSync(join(repoRoot, 'docs', '06_go_live', 'ASSETS_REGISTER.md'), 'utf8');
  assert.match(registerDoc, /wellness-mark\.svg/);

  for (const asset of manifest.assets) {
    assert.equal(asset.containsRecognizableFace, false);
    assert.ok(asset.alt.length >= 15, `Teks alt aset ${asset.id} terlalu pendek`);
    assert.match(registerDoc, new RegExp(asset.id));

    for (const rel of [asset.webp, asset.fallback]) {
      const diskPath = join(repoRoot, 'frontend', 'public', rel.replace(/^\/+/, ''));
      assert.equal(existsSync(diskPath), true, `Berkas aset hilang: ${rel}`);
      const size = statSync(diskPath).size;
      assert.ok(size > 0 && size <= 204800, `Ukuran aset ${rel} (${size}B) harus >0 dan <=200KB`);
    }
  }
});

test('GL-12: PANDUAN_PEMILIK.md tersedia dengan skenario bagaimana jika, estimasi biaya, dan ringkasan 1 halaman slide', () => {
  const ownerGuidePath = join(repoRoot, 'docs', '07_presentasi', 'PANDUAN_PEMILIK.md');
  assert.equal(existsSync(ownerGuidePath), true);
  const content = readFileSync(ownerGuidePath, 'utf8');
  assert.match(content, /Tiga Sudut Pandang/i);
  assert.match(content, /Estimasi Biaya Operasional Bulanan/i);
  assert.match(content, /Pembagian Tanggung Jawab/i);
  assert.match(content, /Bagaimana Jika/i);
  assert.match(content, /Ringkasan 1 Halaman.*Slide Presentasi/i);
});
