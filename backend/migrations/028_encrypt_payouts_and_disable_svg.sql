-- Migrasi 028: Dukungan enkripsi nomor rekening penarikan dana (last4)
-- dan penghapusan total dukungan unggah media SVG (hanya JPG, PNG, WebP).

ALTER TABLE wallet_withdrawals
  ADD COLUMN IF NOT EXISTS account_number_last4 text;

UPDATE wallet_withdrawals
SET account_number_last4 = right(regexp_replace(account_number, '\s+', '', 'g'), 4)
WHERE account_number_last4 IS NULL;

-- Bersihkan referensi aset SVG lama (jika pernah ada) sebelum memperketat CHECK constraint.
UPDATE studio
SET logo_media_id = NULL
WHERE logo_media_id IN (SELECT id FROM media_assets WHERE mime_type = 'image/svg+xml');

UPDATE studio
SET hero_media_id = NULL
WHERE hero_media_id IN (SELECT id FROM media_assets WHERE mime_type = 'image/svg+xml');

UPDATE community_events
SET banner_media_id = NULL
WHERE banner_media_id IN (SELECT id FROM media_assets WHERE mime_type = 'image/svg+xml');

DELETE FROM studio_gallery
WHERE media_id IN (SELECT id FROM media_assets WHERE mime_type = 'image/svg+xml');

DELETE FROM site_content_media
WHERE media_id IN (SELECT id FROM media_assets WHERE mime_type = 'image/svg+xml');

DELETE FROM media_assets
WHERE mime_type = 'image/svg+xml';

ALTER TABLE media_assets DROP CONSTRAINT IF EXISTS media_assets_mime_type_check;
ALTER TABLE media_assets ADD CONSTRAINT media_assets_mime_type_check CHECK (
  mime_type IN ('image/jpeg', 'image/png', 'image/webp')
);
