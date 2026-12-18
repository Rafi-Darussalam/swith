-- Keep the application's two storage buckets aligned with ADR-005.
-- CI's plain PostgreSQL service has no Supabase Storage schema, so apply only
-- when the migration runs against a Supabase project.

DO $storage_buckets$
BEGIN
  IF to_regclass('storage.buckets') IS NOT NULL THEN
    INSERT INTO storage.buckets (
      id,
      name,
      public,
      file_size_limit,
      allowed_mime_types
    )
    VALUES (
      'public-listings',
      'public-listings',
      TRUE,
      4194304,
      ARRAY['image/jpeg', 'image/png']::text[]
    )
    ON CONFLICT (id) DO UPDATE
    SET
      name = EXCLUDED.name,
      public = EXCLUDED.public,
      file_size_limit = EXCLUDED.file_size_limit,
      allowed_mime_types = EXCLUDED.allowed_mime_types;

    INSERT INTO storage.buckets (
      id,
      name,
      public,
      file_size_limit,
      allowed_mime_types
    )
    VALUES (
      'private-verification',
      'private-verification',
      FALSE,
      4194304,
      ARRAY['image/jpeg', 'image/png', 'application/pdf']::text[]
    )
    ON CONFLICT (id) DO UPDATE
    SET
      name = EXCLUDED.name,
      public = EXCLUDED.public,
      file_size_limit = EXCLUDED.file_size_limit,
      allowed_mime_types = EXCLUDED.allowed_mime_types;
  END IF;
END;
$storage_buckets$;
