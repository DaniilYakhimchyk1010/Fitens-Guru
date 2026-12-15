CREATE TABLE IF NOT EXISTS client_training_days (
  id BIGSERIAL PRIMARY KEY,
  client_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  training_day DATE,
  weekday_code SMALLINT CHECK (weekday_code BETWEEN 1 AND 7),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT client_training_days_unique UNIQUE (client_id, training_day)
);

CREATE INDEX IF NOT EXISTS idx_client_training_days_client_day
  ON client_training_days (client_id, training_day);
