const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const runtimeFile = path.join(os.tmpdir(), `duel-questions-${process.pid}.json`);
process.env.DUEL_QUESTIONS_FILE = runtimeFile;

const bank = require('../services/duelQuestionBank');
const referralService = require('../services/referralService');
const { buildDuelMenuKeyboard, buildChallengeKeyboard } = require('../handlers/duel');

test('seed has verified questions for the main subjects and NMT grades', () => {
  const rows = bank.loadSeedQuestions();
  assert.ok(rows.length >= 150);
  assert.ok(rows.length <= 300);

  for (const subject of ['Математика', 'Українська мова', 'Історія України', 'Англійська мова', 'Біологія', 'Фізика']) {
    assert.ok(rows.some((row) => row.subject === subject), subject);
  }

  for (const grade of [9, 10, 11]) {
    const nmt = rows.filter((row) => row.is_nmt && row.grade === grade);
    assert.ok(nmt.length >= 5, `НМТ для ${grade} класу`);
  }

  rows.forEach((row) => {
    assert.equal(row.options.length, 4);
    assert.ok(row.correctIndex >= 0 && row.correctIndex <= 3);
  });
});

test('a normal duel picks 5 questions from the bank without waiting', () => {
  const started = Date.now();
  const picked = bank.pickQuestions({ subject: 'Математика', grade: 6, count: 5, random: () => 0.3 });
  assert.equal(picked.length, 5);
  assert.ok(Date.now() - started < 1000);
  picked.forEach((row) => {
    assert.equal(row.options.length, 4);
    assert.equal(row.subject, 'Математика');
  });
});

test('NMT trainer uses only is_nmt questions', () => {
  const picked = bank.pickQuestions({ grade: 11, count: 5, nmt: true, random: () => 0.2 });
  assert.equal(picked.length, 5);
  assert.ok(picked.every((row) => row.is_nmt));
});

test('a rare topic does not invent questions from another subject', () => {
  const picked = bank.pickQuestions({ subject: 'Астрофізика чорних дір', grade: 11, count: 5 });
  assert.ok(picked.length < 5);
});

test('grades 9-11 see the NMT button and the challenge link is a duel deep link', () => {
  const junior = JSON.stringify(buildDuelMenuKeyboard({ class: 7 }));
  const senior = JSON.stringify(buildDuelMenuKeyboard({ class: 10 }));
  assert.equal(junior.includes('Тренажер НМТ'), false);
  assert.equal(senior.includes('🎯 Тренажер НМТ'), true);

  const link = referralService.buildDuelChallengeLink('SchoolmateBot', 'AB12CD');
  assert.equal(link, 'https://t.me/SchoolmateBot?start=duel_AB12CD');
  const keyboard = buildChallengeKeyboard(link);
  assert.equal(keyboard.inline_keyboard[0][0].text, '⚔️ Кинути виклик другу');
  assert.match(keyboard.inline_keyboard[0][0].url, /duel_AB12CD/);
});

test('duel deep link is also a referral code for a new classmate', () => {
  assert.equal(referralService.parseDuelStartPayload('/start duel_AB12CD'), 'AB12CD');
  assert.equal(referralService.parseDuelStartPayload('/start ref_AB12CD'), null);
  assert.equal(referralService.parseStartPayload('/start duel_AB12CD'), 'AB12CD');
  assert.equal(referralService.parseStartPayload('/start ref_ABC123'), 'ABC123');
});

test('seeding the same questions twice uses upsert and does not require new ids', async () => {
  const calls = [];
  const client = {
    query: async (sql) => {
      calls.push(sql);
    },
  };
  const sample = bank.loadSeedQuestions().slice(0, 3);
  const first = await bank.upsertQuestions(client, sample);
  const second = await bank.upsertQuestions(client, sample);
  assert.equal(first, 3);
  assert.equal(second, 3);
  const upserts = calls.filter((sql) => sql.includes('ON CONFLICT (id) DO UPDATE'));
  assert.equal(upserts.length, 6);
});

test.after(() => {
  fs.rmSync(runtimeFile, { force: true });
});
