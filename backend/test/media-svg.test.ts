import assert from 'node:assert/strict';
import test from 'node:test';
import { resolve } from 'node:path';
import { imageType } from '../src/content/content';
import { detectRasterImage, resolveSafeMediaPath } from '../src/shared/media-storage';

function makePngBuffer(): Buffer {
  // Minimal valid PNG header (8-byte signature + IHDR chunk length/type + 8 padding bytes)
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    Buffer.from([0, 0, 0, 13]),
    Buffer.from('IHDR', 'ascii'),
    Buffer.alloc(12),
  ]);
}

function makeJpegBuffer(): Buffer {
  return Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(16)]);
}

function makeWebpBuffer(): Buffer {
  return Buffer.concat([
    Buffer.from('RIFF', 'ascii'),
    Buffer.from([0x24, 0x00, 0x00, 0x00]),
    Buffer.from('WEBP', 'ascii'),
    Buffer.from('VP8 ', 'ascii'),
  ]);
}

test('imageType dan detectRasterImage selalu menolak SVG (baik polos maupun berbahaya)', () => {
  const cleanSvg = Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 40"><path fill="#fff" d="M0 0h100v40H0z"/></svg>',
    'utf8',
  );
  const unsafeSvg = Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><script>alert(1)</script></svg>',
    'utf8',
  );

  assert.equal(
    imageType({ originalname: 'brand-logo.svg', mimetype: 'image/svg+xml', size: cleanSvg.length, buffer: cleanSvg }),
    null,
  );
  assert.equal(
    detectRasterImage({
      originalname: 'brand-logo.png',
      mimetype: 'image/png',
      size: cleanSvg.length,
      buffer: cleanSvg,
    }),
    null,
  );
  assert.equal(
    imageType({ originalname: 'unsafe.svg', mimetype: 'image/svg+xml', size: unsafeSvg.length, buffer: unsafeSvg }),
    null,
  );
});

test('detectRasterImage menerima PNG, JPEG, dan WebP valid serta menolak ekstensi palsu', () => {
  const png = makePngBuffer();
  const jpg = makeJpegBuffer();
  const webp = makeWebpBuffer();

  assert.deepEqual(
    detectRasterImage({ originalname: 'logo.png', mimetype: 'image/png', size: png.length, buffer: png }),
    { mime: 'image/png', extension: 'png' },
  );
  assert.deepEqual(
    detectRasterImage({ originalname: 'photo.jpg', mimetype: 'image/jpeg', size: jpg.length, buffer: jpg }),
    { mime: 'image/jpeg', extension: 'jpg' },
  );
  assert.deepEqual(
    detectRasterImage({ originalname: 'banner.webp', mimetype: 'image/webp', size: webp.length, buffer: webp }),
    { mime: 'image/webp', extension: 'webp' },
  );

  // HTML/JS yang menyamar sebagai JPEG harus ditolak
  const fakeJpg = Buffer.from('<html><script>alert(1)</script></html>', 'utf8');
  assert.equal(
    detectRasterImage({ originalname: 'proof.jpg', mimetype: 'image/jpeg', size: fakeJpg.length, buffer: fakeJpg }),
    null,
  );

  // Magic bytes PNG tetapi MIME disetel JPEG harus ditolak
  assert.equal(
    detectRasterImage({ originalname: 'mismatch.jpg', mimetype: 'image/jpeg', size: png.length, buffer: png }),
    null,
  );
});

test('resolveSafeMediaPath memblokir path traversal, SVG, dan pola nama tidak sah', () => {
  const base = resolve('tmp-media-test-root');
  const uuid = '123e4567-e89b-12d3-a456-426614174000';

  const okPublic = resolveSafeMediaPath(`${uuid}.png`, base);
  assert.equal(okPublic, resolve(base, `${uuid}.png`));

  const okAvatar = resolveSafeMediaPath(`avatar-${uuid}.webp`, base);
  assert.equal(okAvatar, resolve(base, `avatar-${uuid}.webp`));

  assert.throws(() => resolveSafeMediaPath(`../${uuid}.png`, base), /tidak valid/);
  assert.throws(() => resolveSafeMediaPath(`..\\${uuid}.png`, base), /tidak valid/);
  assert.throws(() => resolveSafeMediaPath(`${uuid}.svg`, base), /tidak valid/);
  assert.throws(() => resolveSafeMediaPath(`${uuid}.html`, base), /tidak valid/);
  assert.throws(() => resolveSafeMediaPath('arbitrary.jpg', base), /tidak valid/);
  assert.throws(() => resolveSafeMediaPath(`${uuid}.png\0.jpg`, base), /tidak valid/);
});
