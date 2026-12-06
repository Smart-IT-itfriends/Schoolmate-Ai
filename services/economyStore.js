const fs = require('fs');
const path = require('path');

const SCHEMA_PATH = path.join(__dirname, '..', 'db', '001_coins_and_transactions.sql');

let pool;
let poolResolved = false;
let schemaPromise = null;

function transactionsFile() {
  return process.env.TRANSACTIONS_FILE
    || path.join(__dirname, '..', 'data', 'transactions.json');
}

function readTransactions() {
  try {
    const raw = fs.readFileSync(transactionsFile(), 'utf8');
    const parsed = JSON.parse(raw || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeTransactions(entries) {
  const filePath = transactionsFile();
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(entries, null, 2), 'utf8');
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
    console.error('PostgreSQL adapter unavailable, coin journal stays on the JSON store:', error.message);
    pool = null;
    return null;
  }
}

function mirrorTransaction(entry) {
  const db = getPool();
  if (!db) {
    return;
  }

  if (!schemaPromise) {
    const schemaSql = fs.readFileSync(SCHEMA_PATH, 'utf8');
    schemaPromise = db.query(schemaSql).catch((error) => {
      schemaPromise = null;
      console.error('Failed to ensure economy schema:', error.message);
      throw error;
    });
  }

  schemaPromise
    .then(() => db.query(
      `INSERT INTO transactions (
         id, user_id, currency, amount, signed_amount, balance_after, direction, reason, meta
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb)
       ON CONFLICT (id) DO NOTHING`,
      [
        entry.id,
        entry.userId,
        entry.currency,
        entry.amount,
        entry.signedAmount,
        entry.balanceAfter,
        entry.direction,
        entry.reason,
        JSON.stringify(entry.meta || {}),
      ]
    ))
    .then(() => {
      if (entry.currency !== 'coins') {
        return null;
      }
      return db.query(
        `INSERT INTO users (id, coins)
         VALUES ($1, $2)
         ON CONFLICT (id) DO UPDATE SET coins = EXCLUDED.coins, updated_at = NOW()`,
        [entry.userId, entry.balanceAfter]
      );
    })
    .catch((error) => {
      console.error('Failed to mirror coin transaction:', error.message);
    });
}

function appendTransaction(entry) {
  const entries = readTransactions();
  entries.push(entry);
  writeTransactions(entries);
  mirrorTransaction(entry);
  return entry;
}

function listTransactions(userId) {
  const entries = readTransactions();
  if (userId === undefined || userId === null) {
    return entries;
  }
  const key = String(userId);
  return entries.filter((entry) => String(entry.userId) === key);
}

module.exports = {
  transactionsFile,
  appendTransaction,
  listTransactions,
  readTransactions,
};
