import { existsSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const DEFAULT_FRONTEND_ROOT = resolve(__dirname, '..')

const PLACEHOLDER_PATTERN =
  /CONTOH,\s*GANTI\s+DENGAN\s+DATA\s+STUDIO|CONTOH-|\(Contoh|contoh-|DRAF untuk ditinjau konsultan hukum/i

const LEGAL_DRAFT_MARKERS = [
  'DRAF untuk ditinjau konsultan hukum, belum disahkan',
  'wajib ditinjau konsultan hukum atau pajak',
]

function collectStringFields(node, pathPrefix, out) {
  if (typeof node === 'string') {
    out.push({ path: pathPrefix, value: node })
    return
  }
  if (Array.isArray(node)) {
    node.forEach((item, index) => collectStringFields(item, `${pathPrefix}[${index}]`, out))
    return
  }
  if (node && typeof node === 'object') {
    for (const [key, val] of Object.entries(node)) {
      if (key === '_comment') continue
      collectStringFields(val, pathPrefix ? `${pathPrefix}.${key}` : key, out)
    }
  }
}

export function resolveContentMode(argv = process.argv.slice(2), env = process.env) {
  const flag = argv.find((arg) => arg.startsWith('--mode='))
  const raw = (flag ? flag.slice('--mode='.length) : env.VITE_CONTENT_MODE ?? env.APP_CONTENT_MODE ?? 'demo')
    .trim()
    .toLowerCase()
  if (raw !== 'demo' && raw !== 'production') {
    throw new Error(`VITE_CONTENT_MODE/APP_CONTENT_MODE tidak valid: '${raw}'. Gunakan 'demo' atau 'production'.`)
  }
  return raw
}

export function validateContentMode(options = {}) {
  const mode = options.mode ?? resolveContentMode()
  const frontendRoot = options.frontendRoot ?? DEFAULT_FRONTEND_ROOT
  const profilePath = options.profilePath ?? join(frontendRoot, 'src', 'config', 'studio-profile.json')
  const assetsManifestPath = options.assetsManifestPath ?? join(frontendRoot, 'src', 'config', 'assets-manifest.json')
  const legalContentPath = options.legalContentPath ?? join(frontendRoot, 'src', 'features', 'public', 'legal-content.ts')
  const publicDir = options.publicDir ?? join(frontendRoot, 'public')

  const profile = options.profileData ?? JSON.parse(readFileSync(profilePath, 'utf8'))
  const manifest = options.manifestData ?? JSON.parse(readFileSync(assetsManifestPath, 'utf8'))
  const legalSource = options.legalSource ?? (existsSync(legalContentPath) ? readFileSync(legalContentPath, 'utf8') : '')

  const errors = []
  const maxBytes = typeof manifest.maxFileSizeBytes === 'number' ? manifest.maxFileSizeBytes : 204800

  // Validasi teknis aset berlaku pada kedua mode (keberadaan berkas, batas 200 KB, dan bebas wajah tanpa lisensi)
  for (const asset of manifest.assets ?? []) {
    if (asset.containsRecognizableFace) {
      errors.push(`Aset '${asset.id}' menandai wajah yang dapat dikenali tanpa lisensi model yang jelas.`)
    }
    if (!asset.alt || String(asset.alt).trim().length < 10) {
      errors.push(`Aset '${asset.id}' belum memiliki teks alt yang bermakna.`)
    }
    if (!options.skipDiskCheck) {
      for (const rel of [asset.webp, asset.fallback]) {
        const diskPath = join(publicDir, String(rel).replace(/^\/+/, ''))
        if (!existsSync(diskPath)) {
          errors.push(`Berkas aset tidak ditemukan: ${rel}`)
        } else {
          const size = statSync(diskPath).size
          if (size <= 0) {
            errors.push(`Berkas aset kosong (0 byte): ${rel}`)
          } else if (size > maxBytes) {
            errors.push(`Berkas aset melebihi batas ${(maxBytes / 1024).toFixed(0)} KB: ${rel} (${(size / 1024).toFixed(1)} KB)`)
          }
        }
      }
    }
  }

  if (mode === 'production') {
    if (profile.contentStatus !== 'final') {
      errors.push(`studio-profile.json: contentStatus masih '${profile.contentStatus}' (harus 'final' untuk mode production).`)
    }
    if (profile.legalStatus !== 'approved') {
      errors.push(`studio-profile.json: legalStatus masih '${profile.legalStatus}' (harus 'approved' setelah disahkan konsultan hukum).`)
    }

    const stringFields = []
    collectStringFields(profile, 'studio-profile', stringFields)
    for (const field of stringFields) {
      if (field.path === 'studio-profile.demoFooterNotice') continue
      if (PLACEHOLDER_PATTERN.test(field.value)) {
        errors.push(`Nilai contoh/draf belum diganti pada ${field.path}: "${field.value}"`)
      }
    }

    for (const asset of manifest.assets ?? []) {
      if (asset.status !== 'final') {
        errors.push(`Aset '${asset.id}' masih berstatus '${asset.status}' (harus diganti foto resmi studio & diubah ke 'final').`)
      }
    }

    const lowerLegal = legalSource.toLowerCase()
    for (const marker of LEGAL_DRAFT_MARKERS) {
      if (lowerLegal.includes(marker.toLowerCase())) {
        errors.push(`Berkas konten legal UI masih memuat penanda draf: "${marker}"`)
      }
    }
  }

  return { mode, ok: errors.length === 0, errors }
}

const isDirectExecution = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)

if (isDirectExecution) {
  try {
    const result = validateContentMode()
    if (!result.ok) {
      process.stderr.write(`\n[content-mode] GAGAL pada mode '${result.mode}' (${result.errors.length} pelanggaran):\n`)
      for (const err of result.errors) {
        process.stderr.write(`  - ${err}\n`)
      }
      process.stderr.write('\nLengkapi data studio di frontend/src/config/studio-profile.json, ganti foto sementara di frontend/src/config/assets-manifest.json, dan sahkan dokumen legal sebelum menjalankan build production.\n')
      process.exit(1)
    }
    process.stdout.write(
      `[content-mode] Validasi lulus (mode=${result.mode}).${result.mode === 'demo' ? ' Penanda pratinjau demo akan tampil di footer.' : ' Siap rilis produksi.'}\n`,
    )
  } catch (error) {
    process.stderr.write(`[content-mode] Error: ${error instanceof Error ? error.message : String(error)}\n`)
    process.exit(1)
  }
}
