-- Профили тренеров: фото, достижения, возраст (имя — в users).

CREATE TABLE IF NOT EXISTS coach_profiles (
    user_id         BIGINT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    photo_url       TEXT,
    achievements    TEXT NOT NULL DEFAULT '',
    age_years       SMALLINT CHECK (age_years IS NULL OR (age_years BETWEEN 16 AND 100)),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Карточки для уже существующих тренеров.
INSERT INTO coach_profiles (user_id)
SELECT u.id
FROM users u
JOIN user_roles ur ON ur.user_id = u.id
JOIN roles r ON r.id = ur.role_id
WHERE r.code = 'COACH'
ON CONFLICT (user_id) DO NOTHING;
