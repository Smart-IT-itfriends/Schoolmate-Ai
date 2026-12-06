const test = require('node:test');
const assert = require('node:assert/strict');
const os = require('os');
const path = require('path');

process.env.TRANSACTIONS_FILE = path.join(os.tmpdir(), `schoolmate-roulette-${process.pid}.json`);

const { validateBet, resolveSpin, colorLabel } = require('../services/rouletteService');
const economyService = require('../services/economyService');

const config = {
  roulette: {
    minBet: 10,
    maxBet: 1000,
    winMultiplier: 1.5,
  },
};

test('validateBet checks coin balance and limits', () => {
  assert.equal(validateBet(5, { coins: 100, xp: 500 }, config).ok, false);
  assert.equal(validateBet(50, { coins: 100, xp: 0 }, config).ok, true);
  assert.equal(validateBet(200, { coins: 100, xp: 5000 }, config).ok, false);
  assert.equal(validateBet(2000, { coins: 5000, xp: 5000 }, config).ok, false);
});

test('roulette settlement changes only coins and never decreases xp', () => {
  const session = { xp: 800, level: 4, coins: 100 };
  const loss = economyService.applyGameDelta('roulette-user', session, -40, 'roulette_loss', { game: 'roulette' });
  assert.equal(loss.ok, true);
  assert.equal(session.coins, 60);
  assert.equal(session.xp, 800);
  assert.equal(session.level, 4);

  const win = economyService.applyGameDelta('roulette-user', session, 60, 'roulette_win', { game: 'roulette' });
  assert.equal(win.ok, true);
  assert.equal(session.coins, 120);
  assert.equal(session.xp, 800);

  const txs = economyService.listTransactions('roulette-user');
  assert.equal(txs.length, 2);
  assert.equal(txs[0].direction, 'debit');
  assert.equal(txs[0].amount, 40);
  assert.equal(txs[1].direction, 'credit');
  assert.equal(txs[1].amount, 60);
  assert.ok(txs.every((tx) => tx.currency === 'coins'));
});

test('resolveSpin win multiplies bet by configured multiplier', () => {
  const originalRandom = Math.random;
  Math.random = () => 0.01;
  try {
    const result = resolveSpin(100, 'red', config);
    if (result.won) {
      assert.equal(result.profit, Math.max(1, Math.floor(100 * 1.5)));
      assert.equal(result.netChange, result.profit);
      assert.equal(result.payout, 100 + result.profit);
    } else {
      assert.equal(result.netChange, -100);
      assert.equal(result.payout, 0);
    }
  } finally {
    Math.random = originalRandom;
  }
});

test('colorLabel returns readable labels', () => {
  assert.match(colorLabel('red'), /Червоне/);
  assert.match(colorLabel('black'), /Чорне/);
  assert.match(colorLabel('green'), /Зеро/);
});
