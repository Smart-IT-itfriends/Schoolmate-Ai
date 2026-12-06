const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const cacheFile = path.join(os.tmpdir(), `ai-cache-${process.pid}.json`);
const usageFile = path.join(os.tmpdir(), `ai-usage-${process.pid}.json`);
process.env.AI_CACHE_FILE = cacheFile;
process.env.AI_USAGE_FILE = usageFile;

const cache = require('../services/aiCacheService');
const quota = require('../services/aiQuotaService');
const explain = require('../handlers/explain');

test('topic normalization collapses case, spaces and punctuation', () => {
  assert.equal(cache.normalizeTopic('  Дроби!!!  '), 'дроби');
  assert.equal(cache.normalizeTopic('Теорема   Піфагора.'), 'теорема піфагора');
  assert.equal(cache.normalizeTopic("П'ять"), "п'ять");

  const first = cache.cacheKey({
    grade: 7,
    subject: ' Математика ',
    topic: 'Дроби!!!',
    contentType: 'explain',
  });
  const second = cache.cacheKey({
    grade: '7',
    subject: 'математика',
    topic: 'дроби',
    contentType: 'Explain',
  });
  assert.equal(first.id, second.id);
  assert.equal(first.topic, 'дроби');
});

test('cache hits, daily limits and dialogue memory', () => {
  fs.writeFileSync(cacheFile, '[]');
  fs.writeFileSync(usageFile, '{}');
  const stored = cache.store({
    grade: 8,
    subject: 'Фізика',
    topic: 'Закон Ома',
    contentType: 'explain',
    response: 'Сила струму пропорційна напрузі.',
  });
  assert.equal(stored.hits_count, 0);

  const firstStudent = cache.lookup({
    grade: 8,
    subject: 'фізика',
    topic: 'закон   Ома!',
    contentType: 'explain',
  });
  const secondStudent = cache.lookup({
    grade: 8,
    subject: 'Фізика',
    topic: 'Закон Ома',
    contentType: 'explain',
  });

  assert.equal(firstStudent.response, 'Сила струму пропорційна напрузі.');
  assert.equal(secondStudent.response, firstStudent.response);
  assert.equal(secondStudent.hitsCount, 2);
  assert.equal(cache.lookup({
    grade: 9,
    subject: 'Фізика',
    topic: 'Закон Ома',
    contentType: 'explain',
  }), null);
  assert.equal(cache.lookup({
    grade: 8,
    subject: 'Фізика',
    topic: 'Закон Ома',
    contentType: 'cheatsheet',
  }), null);

  cache.lookup({
    grade: 8,
    subject: 'Фізика',
    topic: 'Закон Ома',
    contentType: 'explain',
  });
  assert.deepEqual(JSON.parse(fs.readFileSync(usageFile, 'utf8')), {});

  assert.equal(quota.textLimit(false), 10);
  assert.equal(quota.textLimit(true), 100);

  const config = {
    messages: {
      aiQuotaFreeExceeded: 'ліміт {limit} Premium',
    },
  };
  let last;
  for (let i = 0; i < 10; i += 1) {
    last = quota.consumeText({ userId: 'free-1', isPremium: false, config });
    assert.equal(last.allowed, true);
    assert.equal(last.used, i + 1);
  }
  const blocked = quota.consumeText({ userId: 'free-1', isPremium: false, config });
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.remaining, 0);
  assert.match(blocked.message, /10/);
  assert.match(blocked.message, /Premium/);
  assert.equal(blocked.keyboard.reply_markup.inline_keyboard[0][0].text, '⭐ Отримати Premium');
  assert.equal(blocked.keyboard.reply_markup.inline_keyboard[0][0].callback_data, 'premium:open');

  fs.writeFileSync(usageFile, '{}');
  const yesterday = new Date('2026-12-05T12:00:00+02:00');
  const today = new Date('2026-12-06T12:00:00+02:00');
  const spent = quota.consumeText({
    userId: 'premium-1',
    isPremium: true,
    now: yesterday,
  });
  assert.equal(spent.allowed, true);

  const todayFirst = quota.consumeText({
    userId: 'premium-1',
    isPremium: true,
    now: today,
  });
  assert.equal(todayFirst.allowed, true);
  assert.equal(todayFirst.used, 1);
  assert.equal(todayFirst.limit, 100);

  const media = quota.consumeMedia({ userId: 'premium-1', isPremium: true, now: today });
  assert.equal(media.allowed, true);
  assert.equal(media.mediaCount, 1);

  const freeMedia = quota.consumeMedia({ userId: 'free-media', isPremium: false, now: today });
  assert.equal(freeMedia.allowed, false);
  assert.equal(freeMedia.keyboard.reply_markup.inline_keyboard[0][0].text, '⭐ Отримати Premium');

  const tiny = { aiQuota: { premiumTextPerDay: 1 } };
  quota.consumeText({ userId: 'premium-cap', isPremium: true, now: today, config: tiny });
  const over = quota.consumeText({ userId: 'premium-cap', isPremium: true, now: today, config: tiny });
  assert.equal(over.allowed, false);
  assert.equal(over.keyboard, null);

  const history = [];
  for (let i = 1; i <= 4; i += 1) {
    history.push({ role: 'user', text: `питання ${i}` });
    history.push({ role: 'model', text: `відповідь ${i}` });
  }
  const trimmed = explain.trimExplainHistory(history);
  assert.equal(trimmed.length, explain.HISTORY_LIMIT);
  assert.equal(trimmed[0].text, 'відповідь 2');
  assert.equal(trimmed[trimmed.length - 1].text, 'відповідь 4');

  const messages = explain.buildFollowUpMessages({
    session: { class: 7, selectedSubject: 'Біологія' },
    topic: 'Клітина',
    history: trimmed,
    followUpText: 'поясни простіше',
  });
  assert.equal(messages[messages.length - 1].text, 'поясни простіше');
  assert.equal(messages.filter((item) => item.text === 'поясни простіше').length, 1);

  const keyboard = explain.explainReplyKeyboard({ selectedSubject: 'Біологія' });
  assert.equal(keyboard.reply_markup.keyboard[0][0], '🔄 Почати нову тему');
  assert.equal(explain.isExplainState('explaining_topic'), true);
  assert.equal(explain.isExplainState({ step: 'explaining_topic', payload: {} }), true);

  const states = { 1: 'explaining_topic' };
  explain.handleExplainTopic(
    { sendMessage: async () => {}, userStates: states },
    1,
    '🔄 Почати нову тему',
    { class: 7, selectedSubject: 'Біологія' },
    { userId: 1, userStates: states, config: {} }
  );
  assert.deepEqual(states[1].payload.explainHistory, []);
});

test.after(() => {
  fs.rmSync(cacheFile, { force: true });
  fs.rmSync(usageFile, { force: true });
});
