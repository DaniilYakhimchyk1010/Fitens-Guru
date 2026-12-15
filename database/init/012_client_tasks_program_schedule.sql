-- Привязка задач к программе и диапазону дат (чтобы после смены программы
-- в календаре на прошлых датах оставалась старая сетка упражнений).

BEGIN;

ALTER TABLE IF EXISTS client_tasks
  ADD COLUMN IF NOT EXISTS program_id BIGINT REFERENCES client_programs(id) ON DELETE SET NULL;

ALTER TABLE IF EXISTS client_tasks
  ADD COLUMN IF NOT EXISTS valid_from DATE;

ALTER TABLE IF EXISTS client_tasks
  ADD COLUMN IF NOT EXISTS valid_until DATE;

-- Привязать существующие задачи к последней программе клиента (если есть).
UPDATE client_tasks t
SET program_id = sub.id
FROM (
  SELECT DISTINCT ON (client_id) id, client_id
  FROM client_programs
  ORDER BY client_id, id DESC
) sub
WHERE t.client_id = sub.client_id
  AND t.program_id IS NULL;

CREATE INDEX IF NOT EXISTS idx_client_tasks_client_program
  ON client_tasks(client_id, program_id);

COMMIT;
