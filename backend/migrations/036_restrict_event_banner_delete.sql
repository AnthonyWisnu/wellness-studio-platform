-- Migrasi 036 (SEC-BL-01): Lindungi banner media event komunitas dari hard-delete tidak sengaja (ON DELETE RESTRICT).
DO $$
DECLARE
  fk_name text;
BEGIN
  FOR fk_name IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'community_events'::regclass
      AND contype = 'f'
      AND pg_get_constraintdef(oid) LIKE '%(banner_media_id)%'
  LOOP
    EXECUTE format('ALTER TABLE community_events DROP CONSTRAINT %I', fk_name);
  END LOOP;
END $$;

ALTER TABLE community_events
  ADD CONSTRAINT community_events_banner_media_id_fkey
  FOREIGN KEY (banner_media_id)
  REFERENCES media_assets(id)
  ON DELETE RESTRICT;
