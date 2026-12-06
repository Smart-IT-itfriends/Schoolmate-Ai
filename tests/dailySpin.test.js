const test = require('node:test');
const assert = require('node:assert/strict');
const os = require('os');
const path = require('path');

process.env.TRANSACTIONS_FILE = path.join(os.tmpdir(), `schoolmate-spin-${process.pid}.json`);

const {
  canSpinToday,
  pickReward,
  applyReward,
  spinDaily,
  isSameDay,
} = require('../services/dailySpinService');

const config = {
  dailySpin: {
    freezeFallbackXp: 15,
    rewards: [
      { id: 'nothing', label: 'Нічого', weight: 50, type: 'none' },
      { id: 'xp_10', label: '+10 XP', weight: 50, type: 'xp', amount: 10 },
    ],
  },
};

test('canSpinToday allows one spin per calendar day', () => {
  const session = {};
  assert.equal(canSpinToday(session), true);

  session.lastDailySpinDate = new Date().toISOString();
  assert.equal(canSpinToday(session), false);

  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  session.lastDailySpinDate = yesterday.toISOString();
  assert.equal(canSpinToday(session), true);
});

test('isSameDay compares calendar dates', () => {
  const base = new Date();
  const morning = new Date(base.getFullYear(), base.getMonth(), base.getDate(), 10, 0, 0);
  const evening = new Date(base.getFullYear(), base.getMonth(), base.getDate(), 22, 0, 0);
  const nextDay = new Date(base.getFullYear(), base.getMonth(), base.getDate() + 1, 1, 0, 0);
  assert.equal(isSameDay(morning, evening), true);
  assert.equal(isSameDay(morning, nextDay), false);
});

test('applyReward grants coins and freeze without changing xp', () => {
  const session = { xp: 40, coins: 0, hasFreezeItem: false, telegramId: 'spin-user' };

  const coinResult = applyReward(session, { type: 'coins', amount: 10, label: '+10 монет' }, config, 'spin-user');
  assert.equal(coinResult.type, 'coins');
  assert.equal(session.coins, 10);
  assert.equal(session.xp, 40);

  const legacyXpPrize = applyReward(session, { type: 'xp', amount: 10, label: '+10 XP' }, config, 'spin-user');
  assert.equal(legacyXpPrize.type, 'coins');
  assert.equal(session.coins, 20);
  assert.equal(session.xp, 40);

  const freezeResult = applyReward(session, { type: 'freeze', label: 'Freeze' }, config, 'spin-user');
  assert.equal(freezeResult.type, 'freeze');
  assert.equal(session.hasFreezeItem, true);
  assert.equal(session.xp, 40);

  const fallback = applyReward(session, { type: 'freeze', label: 'Freeze' }, config, 'spin-user');
  assert.equal(fallback.type, 'coins');
  assert.equal(session.coins, 35);
  assert.equal(session.xp, 40);
});

test('spinDaily blocks second spin same day and does not change xp', () => {
  const session = { xp: 15, coins: 0, hasFreezeItem: false, telegramId: 'spin-day' };
  const first = spinDaily(session, config, 'spin-day');
  assert.equal(first.ok, true);
  assert.equal(session.xp, 15);

  const second = spinDaily(session, config, 'spin-day');
  assert.equal(second.ok, false);
  assert.equal(second.code, 'already_spun');
  assert.equal(session.xp, 15);
});

test('pickReward returns configured reward', () => {
  const originalRandom = Math.random;
  Math.random = () => 0.99;
  try {
    const reward = pickReward(config);
    assert.equal(reward.id, 'xp_10');
  } finally {
    Math.random = originalRandom;
  }
});
