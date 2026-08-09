const test = require('node:test');
const assert = require('node:assert/strict');
const xpShopService = require('../services/xpShopService');
const userService = require('../services/userService');
const fs = require('fs');
const path = require('path');

const USERS_FILE = process.env.USERS_FILE || path.join(__dirname, '..', 'data', 'users.json');

test('purchase hint pack deducts XP and adds tokens', async () => {
  const users = userService.loadUsers();
  const backup = JSON.stringify(users);
  const userId = '999001';
  users[userId] = {
    step: 'completed',
    xp: 200,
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
    assert.equal(session.xp, 125);
  } finally {
    fs.writeFileSync(USERS_FILE, backup);
  }
});

test('purchase fails with insufficient XP', async () => {
  const users = userService.loadUsers();
  const backup = JSON.stringify(users);
  const userId = '999002';
  users[userId] = { step: 'completed', xp: 10, name: 'Poor', class: 5 };
  fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2));

  try {
    const result = await xpShopService.purchaseProduct(userId, 'hints_5');
    assert.equal(result.ok, false);
    assert.equal(result.error, 'insufficient');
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
  users[userId] = { step: 'completed', xp: 500, name: 'Style', class: 8 };
  fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2));

  try {
    const product = xpShopService.getProduct('emoji_schoolmate');
    const result = await xpShopService.purchaseProduct(userId, 'emoji_schoolmate');
    assert.equal(result.ok, true);
    const session = userService.getSession(userId);
    assert.equal(xpShopService.getProfileBadge(session), product.profileBadge);
  } finally {
    fs.writeFileSync(USERS_FILE, backup);
  }
});
