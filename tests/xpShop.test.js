const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

process.env.TRANSACTIONS_FILE = path.join(os.tmpdir(), `schoolmate-shop-${process.pid}.json`);

const xpShopService = require('../services/xpShopService');
const userService = require('../services/userService');
const economyService = require('../services/economyService');

const USERS_FILE = process.env.USERS_FILE || path.join(__dirname, '..', 'data', 'users.json');

test('purchase hint pack deducts coins and never reduces xp', async () => {
  const users = userService.loadUsers();
  const backup = JSON.stringify(users);
  const userId = '999001';
  users[userId] = {
    step: 'completed',
    xp: 200,
    coins: 200,
    name: 'Test',
    class: 5,
  };
  fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2));

  try {
    const result = await xpShopService.purchaseProduct(userId, 'hints_5');
    assert.equal(result.ok, true);
    assert.equal(result.granted.hints, 5);
    const session = userService.getSession(userId);
    assert.equal(xpShopService.getHintTokens(session), 5);
    assert.equal(session.xp, 200);
    assert.equal(session.coins, 125);
    const debit = economyService.listTransactions(userId).find((tx) => tx.direction === 'debit');
    assert.equal(debit.amount, 75);
    assert.equal(debit.currency, 'coins');
    assert.equal(debit.reason, 'shop_purchase');
  } finally {
    fs.writeFileSync(USERS_FILE, backup);
  }
});

test('purchase fails with insufficient coins even if xp is high', async () => {
  const users = userService.loadUsers();
  const backup = JSON.stringify(users);
  const userId = '999002';
  users[userId] = { step: 'completed', xp: 500, coins: 10, name: 'Poor', class: 5 };
  fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2));

  try {
    const result = await xpShopService.purchaseProduct(userId, 'hints_5');
    assert.equal(result.ok, false);
    assert.equal(result.error, 'insufficient');
    const session = userService.getSession(userId);
    assert.equal(session.xp, 500);
    assert.equal(session.coins, 10);
    assert.equal(economyService.listTransactions(userId).length, 0);
  } finally {
    fs.writeFileSync(USERS_FILE, backup);
  }
});

test('consumeHintToken', () => {
  const session = {
    xpShop: { hintTokens: 2, cards: [], ownedEmojiPacks: [], ownedStickerPacks: [] },
  };
  assert.equal(xpShopService.consumeHintToken(session), true);
  assert.equal(xpShopService.getHintTokens(session), 1);
  assert.equal(xpShopService.consumeHintToken(session), true);
  assert.equal(xpShopService.consumeHintToken(session), false);
});

test('emoji pack sets profile badge', async () => {
  const users = userService.loadUsers();
  const backup = JSON.stringify(users);
  const userId = '999003';
  users[userId] = { step: 'completed', xp: 500, coins: 500, name: 'Style', class: 8 };
  fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2));

  try {
    const product = xpShopService.getProduct('emoji_schoolmate');
    const result = await xpShopService.purchaseProduct(userId, 'emoji_schoolmate');
    assert.equal(result.ok, true);
    const session = userService.getSession(userId);
    assert.equal(xpShopService.getProfileBadge(session), product.profileBadge);
    assert.equal(session.xp, 500);
    assert.equal(session.coins, 380);
  } finally {
    fs.writeFileSync(USERS_FILE, backup);
  }
});
