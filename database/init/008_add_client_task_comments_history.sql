CREATE TABLE IF NOT EXISTS client_task_comments (
  id BIGSERIAL PRIMARY KEY,
  task_id BIGINT NOT NULL REFERENCES client_tasks(id) ON DELETE CASCADE,
  coach_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
  comment_text TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_client_task_comments_task
  ON client_task_comments (task_id, created_at DESC);
