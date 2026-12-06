-- Питання для дуелей знань. Скрипт scripts/seed-duel-questions.js безпечно запускати повторно.

CREATE TABLE IF NOT EXISTS duel_questions (
  id TEXT PRIMARY KEY,
  subject TEXT NOT NULL,
  grade INTEGER NOT NULL CHECK (grade BETWEEN 1 AND 11),
  topic TEXT,
  question TEXT NOT NULL,
  options JSONB NOT NULL,
  correct_index INTEGER NOT NULL CHECK (correct_index BETWEEN 0 AND 3),
  is_nmt BOOLEAN NOT NULL DEFAULT FALSE,
  source TEXT NOT NULL DEFAULT 'seed',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS duel_questions_natural_idx
  ON duel_questions (subject, grade, question);

CREATE INDEX IF NOT EXISTS duel_questions_lookup_idx
  ON duel_questions (subject, grade, is_nmt);
