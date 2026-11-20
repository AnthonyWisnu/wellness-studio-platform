import { detectRasterImage, maxBytes, mediaDirectory, type Upload } from '../shared/media-storage';

export { maxBytes, mediaDirectory, type Upload };
export { MediaService } from './services/media.service';
export { PublicMediaController } from './controllers/public-media.controller';
export { AdminContentController, ContentDto } from './controllers/admin-content.controller';

/** Hanya menerima gambar raster JPG, PNG, dan WebP berdasarkan magic bytes (tanpa dukungan SVG). */
export function imageType(file: Upload): { mime: string; extension: string } | null {
  return detectRasterImage(file);
}
