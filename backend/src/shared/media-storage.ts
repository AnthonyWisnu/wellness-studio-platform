import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import { BadRequestException, NotFoundException } from '@nestjs/common';

export const maxBytes = 5 * 1024 * 1024;
export type Upload = { originalname: string; mimetype: string; size: number; buffer: Buffer };

const SAFE_STORAGE_NAME =
  /^(?:avatar-)?[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(?:jpg|png|webp)$/i;

export function getMediaDirectory(): string {
  return resolve(process.env.MEDIA_STORAGE_DIR ?? 'uploads');
}

export const mediaDirectory = getMediaDirectory();

/** Memastikan nama berkas sesuai pola UUID raster dan selalu berada di dalam direktori media. */
export function resolveSafeMediaPath(storagePath: string, baseDir = getMediaDirectory()): string {
  if (!SAFE_STORAGE_NAME.test(storagePath)) {
    throw new BadRequestException('Nama berkas media tidak valid');
  }
  const normalizedBase = resolve(baseDir);
  const fullPath = resolve(normalizedBase, storagePath);
  if (!fullPath.startsWith(`${normalizedBase}${sep}`)) {
    throw new BadRequestException('Jalur berkas media di luar direktori penyimpanan');
  }
  return fullPath;
}

/** Validasi ketat tipe gambar berbasis magic bytes. Hanya JPG, PNG, dan WebP (tanpa SVG). */
export function detectRasterImage(file: Upload): { mime: string; extension: string } | null {
  const b = file.buffer;
  if (!b || b.length < 12) return null;
  const mime = (file.mimetype ?? '').toLowerCase();

  if (
    (mime === 'image/jpeg' || mime === 'image/jpg') &&
    b[0] === 0xff &&
    b[1] === 0xd8 &&
    b[2] === 0xff
  ) {
    return { mime: 'image/jpeg', extension: 'jpg' };
  }

  if (
    mime === 'image/png' &&
    b.length >= 24 &&
    b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) &&
    b.subarray(12, 16).toString() === 'IHDR'
  ) {
    return { mime: 'image/png', extension: 'png' };
  }

  if (
    mime === 'image/webp' &&
    b.length >= 16 &&
    b.subarray(0, 4).toString() === 'RIFF' &&
    b.subarray(8, 12).toString() === 'WEBP'
  ) {
    return { mime: 'image/webp', extension: 'webp' };
  }

  return null;
}

export async function writeMediaFile(storagePath: string, buffer: Buffer): Promise<string> {
  const dir = getMediaDirectory();
  const fullPath = resolveSafeMediaPath(storagePath, dir);
  await mkdir(dir, { recursive: true });
  await writeFile(fullPath, buffer, { flag: 'wx' });
  return fullPath;
}

export async function readMediaFile(storagePath: string): Promise<Buffer> {
  const fullPath = resolveSafeMediaPath(storagePath);
  try {
    return await readFile(fullPath);
  } catch (error) {
    if ((error as { code?: string }).code === 'ENOENT') {
      throw new NotFoundException('Berkas media tidak ditemukan');
    }
    throw error;
  }
}

export const INLINE_IMAGE_CSP =
  "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'none'";

/** Menyetel header keamanan & tampilan gambar raster inline agar aman dibuka di tab baru browser. */
export function setInlineImageSecurityHeaders(
  response: { setHeader(name: string, value: string): unknown },
  mimeType: string,
  cacheControl: string,
): void {
  response.setHeader('Content-Type', mimeType);
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('Content-Disposition', 'inline');
  response.setHeader('Cache-Control', cacheControl);
  response.setHeader('Content-Security-Policy', INLINE_IMAGE_CSP);
}

export async function deleteMediaFile(storagePath: string): Promise<void> {
  const fullPath = resolveSafeMediaPath(storagePath);
  await unlink(fullPath).catch((error) => {
    if ((error as { code?: string }).code !== 'ENOENT') throw error;
  });
}
