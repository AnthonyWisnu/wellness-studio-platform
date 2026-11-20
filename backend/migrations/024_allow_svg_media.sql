-- Migrasi 024: Izinkan Aset Gambar SVG di Pustaka Media Publik

ALTER TABLE media_assets DROP CONSTRAINT IF EXISTS media_assets_mime_type_check;
ALTER TABLE media_assets ADD CONSTRAINT media_assets_mime_type_check CHECK (
  mime_type IN ('image/jpeg', 'image/png', 'image/webp', 'image/svg+xml')
);
