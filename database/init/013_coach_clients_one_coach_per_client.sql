-- Один активный тренер на клиента: PK по client_id (повторное назначение переносит клиента).

DO $$
DECLARE
  pk_col_count int;
BEGIN
  SELECT COUNT(*)::int INTO pk_col_count
  FROM information_schema.key_column_usage kcu
  WHERE kcu.table_schema = 'public'
    AND kcu.table_name = 'coach_clients'
    AND kcu.constraint_name = (
      SELECT tc.constraint_name
      FROM information_schema.table_constraints tc
      WHERE tc.table_schema = 'public'
        AND tc.table_name = 'coach_clients'
        AND tc.constraint_type = 'PRIMARY KEY'
      LIMIT 1
    );

  IF pk_col_count = 2 THEN
    DELETE FROM coach_clients
    WHERE ctid NOT IN (
      SELECT DISTINCT ON (client_id) ctid
      FROM coach_clients
      ORDER BY client_id, assigned_at DESC, coach_id ASC
    );
    ALTER TABLE coach_clients DROP CONSTRAINT IF EXISTS coach_clients_pkey;
    ALTER TABLE coach_clients ADD PRIMARY KEY (client_id);
  END IF;
END $$;

DROP INDEX IF EXISTS idx_coach_clients_client;
CREATE INDEX IF NOT EXISTS idx_coach_clients_coach ON coach_clients(coach_id);
