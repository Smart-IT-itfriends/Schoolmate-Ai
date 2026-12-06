#!/usr/bin/env node
/**
 * Ідемпотентно завантажує data/seed_duel_questions.json у таблицю duel_questions.
 * Без DATABASE_URL лише перевіряє файл: бот і так читає його локально.
 */
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { writeSeedFile } = require('./duelQuestionCatalog');
const { loadSeedQuestions, upsertQuestions } = require('../services/duelQuestionBank');

async function main() {
  const seedPath = path.join(__dirname, '..', 'data', 'seed_duel_questions.json');
  if (!fs.existsSync(seedPath)) {
    writeSeedFile(seedPath);
  }

  const rows = loadSeedQuestions();
  if (rows.length < 150) {
    throw new Error(`У наборі лише ${rows.length} валідних питань, потрібно щонайменше 150.`);
  }

  const subjects = new Set(rows.map((row) => row.subject));
  const nmt = rows.filter((row) => row.is_nmt).length;
  console.log(`Питань: ${rows.length}. НМТ: ${nmt}. Предмети: ${[...subjects].join(', ')}.`);

  if (!process.env.DATABASE_URL) {
    console.log('DATABASE_URL не задано. Файл перевірено, у боті працює локальна база питань.');
    return;
  }

  const { Pool } = require('pg');
  const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
  try {
    const written = await upsertQuestions(pool, rows);
    console.log(`PostgreSQL оновлено: ${written} питань (повторний запуск не створює дублікатів).`);
  } finally {
    await pool.end();
  }
}

main().catch((error) => {
  console.error(error.message || error);
  process.exit(1);
});
