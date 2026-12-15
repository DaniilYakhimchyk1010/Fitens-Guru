ALTER TABLE IF EXISTS users
ADD COLUMN IF NOT EXISTS google_sub VARCHAR(255);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'users_google_sub_key'
  ) THEN
    ALTER TABLE users ADD CONSTRAINT users_google_sub_key UNIQUE (google_sub);
  END IF;
END $$;
