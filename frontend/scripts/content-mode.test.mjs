import test from 'node:test'
import assert from 'node:assert/strict'
import { resolveContentMode, validateContentMode } from './validate-content-mode.mjs'

test('GL-10: mode demo lulus pada konfigurasi contoh & aset sementara <= 200 KB', () => {
  const result = validateContentMode({ mode: 'demo' })
  assert.equal(result.mode, 'demo')
  assert.equal(result.ok, true, `Ekspektasi lulus mode demo, namun ditemukan error: ${result.errors.join('; ')}`)
})

test('GL-10 & GL-11: mode production GAGAL keras saat masih ada data contoh, draf hukum, atau aset sementara', () => {
  const result = validateContentMode({ mode: 'production' })
  assert.equal(result.mode, 'production')
  assert.equal(result.ok, false)
  assert.ok(result.errors.some((e) => /contentStatus/.test(e)), 'Harus mendeteksi contentStatus belum final')
  assert.ok(result.errors.some((e) => /legalStatus/.test(e)), 'Harus mendeteksi legalStatus belum approved')
  assert.ok(result.errors.some((e) => /CONTOH/.test(e)), 'Harus mendeteksi penanda CONTOH pada studio-profile.json')
  assert.ok(result.errors.some((e) => /sementara/.test(e)), 'Harus mendeteksi aset berstatus sementara')
  assert.ok(
    result.errors.some((e) => /wajib ditinjau konsultan hukum atau pajak/i.test(e)),
    'Harus mendeteksi klausul draf hukum di legal-content.ts',
  )
})

test('GL-10 & GL-11: mode production LULUS penuh ketika seluruh data studio, dokumen legal, dan aset sudah final', () => {
  const cleanProfile = {
    contentStatus: 'final',
    legalStatus: 'approved',
    legalVersion: '2026-12-v1',
    legalStatusBanner: '',
    demoFooterNotice: 'Catatan internal demo tidak ditampilkan di production.',
    studio: {
      brandName: { value: 'Surya Prana Bali', status: 'FINAL' },
      legalEntityName: { value: 'PT Surya Prana Sejahtera', status: 'FINAL' },
      nib: { value: '9120304050607', status: 'FINAL' },
      businessAddress: { value: 'Jl. Raya Canggu No. 12, Badung, Bali', status: 'FINAL' },
      pdpPicEmail: { value: 'privasi@suryaprana.id', status: 'FINAL' },
    },
  }
  const cleanManifest = {
    maxFileSizeBytes: 204800,
    assets: [
      {
        id: 'wellness-studio-hero',
        webp: '/images/wellness-studio-hero.webp',
        fallback: '/images/wellness-studio-hero.jpg',
        alt: 'Ruang utama resmi studio wellness di Canggu Bali',
        containsRecognizableFace: false,
        status: 'final',
      },
    ],
  }
  const cleanLegalSource = 'export const APPROVED_LEGAL = "Kebijakan Privasi resmi telah disahkan."'

  const result = validateContentMode({
    mode: 'production',
    profileData: cleanProfile,
    manifestData: cleanManifest,
    legalSource: cleanLegalSource,
  })
  assert.equal(result.ok, true, `Ekspektasi lulus mode production, error: ${result.errors.join('; ')}`)
})

test('GL-10: resolveContentMode menolak nilai mode tidak dikenal', () => {
  assert.equal(resolveContentMode([], {}), 'demo')
  assert.equal(resolveContentMode(['--mode=production'], {}), 'production')
  assert.throws(() => resolveContentMode([], { VITE_CONTENT_MODE: 'staging_invalid' }), /tidak valid/)
})
