const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const txFile = path.join(os.tmpdir(), `schoolmate-economy-${process.pid}.json`);
process.env.TRANSACTIONS_FILE = txFile;

const economyService = require('../services/economyService');

test('coin credits and debits are journaled and never change xp', () => {
  const session = { xp: 300, level: 2, coins: 0 };

  const credit = economyService.addCoins('econ-1', session, 50, 'quiz');
  assert.equal(credit.ok, true);
  assert.equal(session.coins, 50);
  assert.equal(session.xp, 300);

  const debit = economyService.spendCoins('econ-1', session, 20, 'shop_purchase', { productId: 'hints_5' });
  assert.equal(debit.ok, true);
  assert.equal(session.coins, 30);
  assert.equal(session.xp, 300);
  assert.equal(session.level, 2);

  const broke = economyService.spendCoins('econ-1', session, 100, 'roulette_loss');
  assert.equal(broke.ok, false);
  assert.equal(broke.error, 'insufficient');
  assert.equal(session.coins, 30);
  assert.equal(session.xp, 300);

  const txs = economyService.listTransactions('econ-1');
  assert.equal(txs.length, 2);
  assert.equal(txs[0].direction, 'credit');
  assert.equal(txs[0].signedAmount, 50);
  assert.equal(txs[0].balanceAfter, 50);
  assert.equal(txs[1].direction, 'debit');
  assert.equal(txs[1].signedAmount, -20);
  assert.equal(txs[1].balanceAfter, 30);
  assert.ok(txs.every((tx) => tx.currency === 'coins' && tx.userId === 'econ-1'));
});

test('learning reward grants xp and coins together', () => {
  const session = { xp: 90, level: 1, coins: 5 };
  const result = economyService.grantLearningReward('econ-2', session, {
    xp: 20,
    coins: 20,
    reason: 'duel',
    meta: { outcome: 'win' },
  });

  assert.equal(result.ok, true);
  assert.equal(session.xp, 110);
  assert.equal(session.coins, 25);
  assert.equal(result.xpResult.oldLevel, 1);
  assert.ok(result.xpResult.newLevel >= 1);

  const txs = economyService.listTransactions('econ-2');
  assert.equal(txs.length, 1);
  assert.equal(txs[0].reason, 'duel');
  assert.equal(txs[0].direction, 'credit');
  assert.equal(txs[0].amount, 20);
});

test('postgres schema defines users.coins and transactions', () => {
  const sql = fs.readFileSync(
    path.join(__dirname, '..', 'db', '001_coins_and_transactions.sql'),
    'utf8'
  );
  assert.match(sql, /coins INTEGER NOT NULL DEFAULT 0/);
  assert.match(sql, /CREATE TABLE IF NOT EXISTS transactions/i);
  assert.match(sql, /user_id TEXT NOT NULL/);
});
