const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const SEED_PATH = path.join(__dirname, '..', 'data', 'seed_duel_questions.json');
const RUNTIME_PATH = process.env.DUEL_QUESTIONS_FILE
  || path.join(__dirname, '..', 'data', 'duel_questions_runtime.json');
const SCHEMA_PATH = path.join(__dirname, '..', 'db', 'schema.sql');

const UPSERT_SQL = `
  INSERT INTO duel_questions (
    id, subject, grade, topic, question, options, correct_index, is_nmt, source
  ) VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8, $9)
  ON CONFLICT (id) DO UPDATE SET
    subject = EXCLUDED.subject,
    grade = EXCLUDED.grade,
    topic = EXCLUDED.topic,
    question = EXCLUDED.question,
    options = EXCLUDED.options,
    correct_index = EXCLUDED.correct_index,
    is_nmt = EXCLUDED.is_nmt,
    source = EXCLUDED.source
`;

let seedCache = null;

function readJsonArray(filePath) {
  try {
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8') || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function questionId(row) {
  if (row.id) {
    return String(row.id);
  }
  return crypto
    .createHash('sha1')
    .update(`${row.subject}|${row.grade}|${row.question}`)
    .digest('hex')
    .slice(0, 16);
}

function normalizeQuestion(row) {
  if (!row || typeof row !== 'object') {
    return null;
  }
  const question = String(row.question || '').trim();
  const subject = String(row.subject || '').trim();
  const grade = Number(row.grade);
  const options = Array.isArray(row.options) ? row.options.map((item) => String(item || '').trim()) : [];
  const correctIndex = Number(row.correctIndex ?? row.correct_index);
  if (
    !question
    || !subject
    || !Number.isInteger(grade)
    || grade < 1
    || grade > 11
    || options.length !== 4
    || new Set(options).size !== 4
    || !Number.isInteger(correctIndex)
    || correctIndex < 0
    || correctIndex > 3
  ) {
    return null;
  }
  return {
    id: questionId({ ...row, subject, grade, question }),
    subject,
    grade,
    topic: row.topic ? String(row.topic) : null,
    question,
    options,
    correctIndex,
    is_nmt: Boolean(row.is_nmt ?? row.isNmt),
    source: row.source || 'seed',
  };
}

function loadSeedQuestions() {
  if (!seedCache) {
    seedCache = readJsonArray(SEED_PATH).map(normalizeQuestion).filter(Boolean);
  }
  return seedCache;
}

function loadRuntimeQuestions() {
  return readJsonArray(RUNTIME_PATH).map(normalizeQuestion).filter(Boolean);
}

function allQuestions() {
  const merged = new Map();
  loadSeedQuestions().forEach((row) => merged.set(row.id, row));
  loadRuntimeQuestions().forEach((row) => merged.set(row.id, row));
  return [...merged.values()];
}

function shuffle(list, random) {
  const copy = list.slice();
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function sameSubject(row, subject) {
  return subject && row.subject.toLowerCase() === String(subject).trim().toLowerCase();
}

function pickQuestions({ subject, grade, count = 5, nmt = false, random = Math.random } = {}) {
  const pool = allQuestions();
  const needed = Math.max(1, Number(count) || 5);
  const gradeNum = Number(grade);
  const hasGrade = Number.isInteger(gradeNum);
  let candidates;

  if (nmt) {
    candidates = pool.filter((row) => row.is_nmt && (!hasGrade || row.grade === gradeNum));
    if (candidates.length < needed) {
      candidates = pool.filter((row) => row.is_nmt);
    }
  } else if (subject) {
    candidates = pool.filter((row) => sameSubject(row, subject) && (!hasGrade || row.grade === gradeNum));
    if (candidates.length < needed) {
      candidates = pool.filter((row) => sameSubject(row, subject));
    }
  } else if (hasGrade) {
    candidates = pool.filter((row) => row.grade === gradeNum);
    if (candidates.length < needed) {
      candidates = pool;
    }
  } else {
    candidates = pool;
  }

  return shuffle(candidates, random).slice(0, needed).map((row) => ({
    question: row.question,
    options: row.options.slice(),
    correctIndex: row.correctIndex,
    subject: row.subject,
    grade: row.grade,
    is_nmt: row.is_nmt,
    id: row.id,
  }));
}

function saveRuntimeQuestions(rows) {
  const existing = readJsonArray(RUNTIME_PATH).map(normalizeQuestion).filter(Boolean);
  const merged = new Map(existing.map((row) => [row.id, row]));
  rows.map(normalizeQuestion).filter(Boolean).forEach((row) => merged.set(row.id, row));
  fs.mkdirSync(path.dirname(RUNTIME_PATH), { recursive: true });
  fs.writeFileSync(RUNTIME_PATH, `${JSON.stringify([...merged.values()], null, 2)}\n`, 'utf8');
  return merged.size;
}

async function upsertQuestions(client, rows) {
  const schemaSql = fs.readFileSync(SCHEMA_PATH, 'utf8');
  await client.query(schemaSql);
  let written = 0;
  for (const raw of rows) {
    const row = normalizeQuestion(raw);
    if (!row) {
      continue;
    }
    await client.query(UPSERT_SQL, [
      row.id,
      row.subject,
      row.grade,
      row.topic,
      row.question,
      JSON.stringify(row.options),
      row.correctIndex,
      row.is_nmt,
      row.source,
    ]);
    written += 1;
  }
  return written;
}

async function saveQuestions(rows) {
  const normalized = rows.map((row) => normalizeQuestion({ ...row, source: row.source || 'gemini' })).filter(Boolean);
  if (!normalized.length) {
    return 0;
  }
  saveRuntimeQuestions(normalized);
  if (!process.env.DATABASE_URL) {
    return normalized.length;
  }
  try {
    const { Pool } = require('pg');
    const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
    try {
      await upsertQuestions(pool, normalized);
    } finally {
      await pool.end();
    }
  } catch (error) {
    console.error('Не вдалося зберегти питання дуелі в PostgreSQL:', error.message || error);
  }
  return normalized.length;
}

module.exports = {
  SEED_PATH,
  RUNTIME_PATH,
  UPSERT_SQL,
  loadSeedQuestions,
  allQuestions,
  pickQuestions,
  normalizeQuestion,
  saveQuestions,
  upsertQuestions,
};
