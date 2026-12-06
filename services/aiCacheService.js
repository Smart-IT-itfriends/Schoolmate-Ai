const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const SCHEMA_PATH = path.join(__dirname, '..', 'db', 'schema.sql');
const DEFAULT_PATH = path.join(__dirname, '..', 'data', 'ai_cache.json');

let pool;
let poolResolved = false;
let schemaPromise = null;

function cacheFile() {
  return process.env.AI_CACHE_FILE || DEFAULT_PATH;
}

function normalizeTopic(value) {
  return String(value || '')
    .replace(/['’ʼ]/g, "'")
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}']+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeSubject(value) {
  return normalizeTopic(value);
}

function normalizeGrade(value) {
  const grade = Number(value);
  if (!Number.isInteger(grade) || grade < 1 || grade > 11) {
    return 0;
  }
  return grade;
}

function cacheKey({ grade, subject, topic, contentType }) {
  const normalized = {
    grade: normalizeGrade(grade),
    subject: normalizeSubject(subject),
    topic: normalizeTopic(topic),
    contentType: String(contentType || '').trim().toLowerCase(),
  };
  const id = crypto
    .createHash('sha1')
    .update([normalized.grade, normalized.subject, normalized.topic, normalized.contentType].join('|'))
    .digest('hex');
  return { id, ...normalized };
}

function readRows() {
  try {
    const parsed = JSON.parse(fs.readFileSync(cacheFile(), 'utf8') || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeRows(rows) {
  const filePath = cacheFile();
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(rows, null, 2), 'utf8');
}

function getPool() {
  if (poolResolved) {
    return pool;
  }
  poolResolved = true;
  if (!process.env.DATABASE_URL) {
    pool = null;
    return null;
  }
  try {
    const { Pool } = require('pg');
    pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 2 });
    return pool;
  } catch (error) {
    console.error('PostgreSQL adapter unavailable, AI cache stays in JSON:', error.message);
    pool = null;
    return null;
  }
}

function ensureSchema(db) {
  if (!schemaPromise) {
    const schemaSql = fs.readFileSync(SCHEMA_PATH, 'utf8');
    schemaPromise = db.query(schemaSql).catch((error) => {
      schemaPromise = null;
      console.error('Failed to ensure AI cache schema:', error.message);
      throw error;
    });
  }
  return schemaPromise;
}

function mirrorRow(row, hit) {
  const db = getPool();
  if (!db) {
    return;
  }
  ensureSchema(db)
    .then(() => {
      if (hit) {
        return db.query(
          `UPDATE ai_cache
           SET hits_count = hits_count + 1, updated_at = NOW()
           WHERE id = $1`,
          [row.id]
        );
      }
      return db.query(
        `INSERT INTO ai_cache (
           id, grade, subject, normalized_topic, content_type, response, hits_count
         ) VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (id) DO UPDATE SET
           response = EXCLUDED.response,
           updated_at = NOW()`,
        [row.id, row.grade, row.subject, row.normalized_topic, row.content_type, row.response, row.hits_count]
      );
    })
    .catch((error) => {
      console.error('Failed to mirror AI cache:', error.message);
    });
}

function store({ grade, subject, topic, contentType, response }) {
  const key = cacheKey({ grade, subject, topic, contentType });
  const text = String(response || '').trim();
  if (!key.topic || !key.contentType || !text) {
    return null;
  }

  const rows = readRows();
  const now = new Date().toISOString();
  let row = rows.find((item) => item.id === key.id);
  if (row) {
    row.response = text;
    row.updated_at = now;
  } else {
    row = {
      id: key.id,
      grade: key.grade,
      subject: key.subject,
      normalized_topic: key.topic,
      content_type: key.contentType,
      response: text,
      hits_count: 0,
      created_at: now,
      updated_at: now,
    };
    rows.push(row);
  }
  writeRows(rows);
  mirrorRow(row, false);
  return row;
}

function lookup({ grade, subject, topic, contentType }) {
  const key = cacheKey({ grade, subject, topic, contentType });
  if (!key.topic || !key.contentType) {
    return null;
  }
  const rows = readRows();
  const row = rows.find((item) => item.id === key.id);
  if (!row || !row.response) {
    return null;
  }
  row.hits_count = Number(row.hits_count || 0) + 1;
  row.updated_at = new Date().toISOString();
  writeRows(rows);
  mirrorRow(row, true);
  return {
    response: row.response,
    hitsCount: row.hits_count,
    grade: row.grade,
    subject: row.subject,
    normalizedTopic: row.normalized_topic,
    contentType: row.content_type,
  };
}

module.exports = {
  normalizeTopic,
  normalizeSubject,
  normalizeGrade,
  cacheKey,
  store,
  lookup,
};
