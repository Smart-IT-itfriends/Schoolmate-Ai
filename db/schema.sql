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

-- Кеш шкільних пояснень і шпаргалок. Повтор тієї самої теми не викликає Gemini.

CREATE TABLE IF NOT EXISTS ai_cache (
  id TEXT PRIMARY KEY,
  grade INTEGER NOT NULL,
  subject TEXT NOT NULL,
  normalized_topic TEXT NOT NULL,
  content_type TEXT NOT NULL,
  response TEXT NOT NULL,
  hits_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS ai_cache_lookup_idx
  ON ai_cache (grade, subject, normalized_topic, content_type);

-- Денні ліміти AI: Free 10 текстів, Premium 100 текстів і медіа.

CREATE TABLE IF NOT EXISTS analytics_events (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  event_name TEXT NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS analytics_events_name_created_idx
  ON analytics_events (event_name, created_at DESC);

CREATE TABLE IF NOT EXISTS ai_daily_usage (
  user_id TEXT NOT NULL,
  usage_date DATE NOT NULL,
  text_count INTEGER NOT NULL DEFAULT 0,
  media_count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, usage_date)
);
