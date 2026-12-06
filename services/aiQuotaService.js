const fs = require('fs');
const path = require('path');
const { getTodayKey } = require('./accessPolicy');

const SCHEMA_PATH = path.join(__dirname, '..', 'db', 'schema.sql');
const DEFAULT_PATH = path.join(__dirname, '..', 'data', 'ai_daily_usage.json');
const PREMIUM_BUTTON = '⭐ Отримати Premium';

let pool;
let poolResolved = false;
let schemaPromise = null;

function usageFile() {
  return process.env.AI_USAGE_FILE || DEFAULT_PATH;
}

function textLimit(isPremium, config) {
  const quota = config?.aiQuota || {};
  if (isPremium) {
    return Number(quota.premiumTextPerDay) > 0 ? Number(quota.premiumTextPerDay) : 100;
  }
  return Number(quota.freeTextPerDay) > 0 ? Number(quota.freeTextPerDay) : 10;
}

function usageDate(now, config) {
  const timeZone = config?.aiQuota?.timezone || config?.exams?.defaultTimezone || 'Europe/Kyiv';
  return getTodayKey(now, timeZone);
}

function readUsage() {
  try {
    const parsed = JSON.parse(fs.readFileSync(usageFile(), 'utf8') || '{}');
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function writeUsage(data) {
  const filePath = usageFile();
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
}

function rowKey(userId, date) {
  return `${String(userId)}|${date}`;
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
    console.error('PostgreSQL adapter unavailable, AI quota stays in JSON:', error.message);
    pool = null;
    return null;
  }
}

function ensureSchema(db) {
  if (!schemaPromise) {
    const schemaSql = fs.readFileSync(SCHEMA_PATH, 'utf8');
    schemaPromise = db.query(schemaSql).catch((error) => {
      schemaPromise = null;
      console.error('Failed to ensure AI quota schema:', error.message);
      throw error;
    });
  }
  return schemaPromise;
}

function mirrorUsage(row) {
  const db = getPool();
  if (!db) {
    return;
  }
  ensureSchema(db)
    .then(() => db.query(
      `INSERT INTO ai_daily_usage (user_id, usage_date, text_count, media_count)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (user_id, usage_date) DO UPDATE SET
         text_count = EXCLUDED.text_count,
         media_count = EXCLUDED.media_count`,
      [row.userId, row.usageDate, row.textCount, row.mediaCount]
    ))
    .catch((error) => {
      console.error('Failed to mirror AI usage:', error.message);
    });
}

function blankRow(userId, date) {
  return {
    userId: String(userId),
    usageDate: date,
    textCount: 0,
    mediaCount: 0,
  };
}

function readRow(userId, date) {
  const all = readUsage();
  return all[rowKey(userId, date)] || blankRow(userId, date);
}

function saveRow(row) {
  const all = readUsage();
  all[rowKey(row.userId, row.usageDate)] = row;
  writeUsage(all);
  mirrorUsage(row);
  return row;
}

function limitMessage(isPremium, limit, config) {
  const template = isPremium
    ? config?.messages?.aiQuotaPremiumExceeded
    : config?.messages?.aiQuotaFreeExceeded;
  const fallback = isPremium
    ? `⏳ Денний ліміт AI вичерпано. Сьогодні вже використано ${limit} текстових запитів Premium. Нові з’являться завтра.`
    : `⏳ Денний ліміт AI вичерпано. Безкоштовно доступно ${limit} текстових пояснень на день. З Premium — 100 запитів на день, а ще фото, голос і відео.`;
  return String(template || fallback).replace('{limit}', String(limit));
}

function premiumOfferKeyboard() {
  return {
    reply_markup: {
      inline_keyboard: [[{ text: PREMIUM_BUTTON, callback_data: 'premium:open' }]],
    },
  };
}

function consumeText({ userId, isPremium = false, now = new Date(), config } = {}) {
  const limit = textLimit(isPremium, config);
  const date = usageDate(now, config);
  const row = readRow(userId, date);
  if (row.textCount >= limit) {
    return {
      allowed: false,
      kind: 'text',
      isPremium: Boolean(isPremium),
      limit,
      used: row.textCount,
      remaining: 0,
      message: limitMessage(Boolean(isPremium), limit, config),
      keyboard: isPremium ? null : premiumOfferKeyboard(),
    };
  }
  row.textCount += 1;
  saveRow(row);
  return {
    allowed: true,
    kind: 'text',
    isPremium: Boolean(isPremium),
    limit,
    used: row.textCount,
    remaining: limit - row.textCount,
  };
}

function refundText({ userId, now = new Date(), config } = {}) {
  const date = usageDate(now, config);
  const row = readRow(userId, date);
  if (row.textCount > 0) {
    row.textCount -= 1;
    saveRow(row);
  }
  return row;
}

function consumeMedia({ userId, isPremium = false, now = new Date(), config } = {}) {
  if (!isPremium) {
    return {
      allowed: false,
      kind: 'media',
      isPremium: false,
      reason: 'premium_required',
      message: limitMessage(false, textLimit(false, config), config),
      keyboard: premiumOfferKeyboard(),
    };
  }
  const date = usageDate(now, config);
  const row = readRow(userId, date);
  row.mediaCount += 1;
  saveRow(row);
  return {
    allowed: true,
    kind: 'media',
    isPremium: true,
    mediaCount: row.mediaCount,
  };
}

module.exports = {
  PREMIUM_BUTTON,
  textLimit,
  usageDate,
  consumeText,
  refundText,
  consumeMedia,
  premiumOfferKeyboard,
  limitMessage,
};
