const { randomUUID } = require('crypto');
const config = require('../config');
const rankService = require('./rankService');
const leaderboardService = require('./leaderboardService');
const economyStore = require('./economyStore');

function ensureCoins(session) {
  if (!session) {
    return 0;
  }
  const value = Number(session.coins);
  session.coins = Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
  return session.coins;
}

function resolveUserId(userId, session) {
  if (userId !== undefined && userId !== null && String(userId).length > 0) {
    return String(userId);
  }
  if (session?.telegramId) {
    return String(session.telegramId);
  }
  return 'unknown';
}

function learningCoinsForXp(xpAmount, appConfig = config) {
  const ratio = Number(appConfig?.economy?.coinsPerXp);
  const safeRatio = Number.isFinite(ratio) ? ratio : 1;
  const xp = Math.max(0, Math.trunc(Number(xpAmount) || 0));
  return Math.max(0, Math.floor(xp * safeRatio));
}

function recordTransaction({
  userId,
  amount,
  signedAmount,
  balanceAfter,
  direction,
  reason,
  meta,
  currency = 'coins',
}) {
  const entry = {
    id: randomUUID(),
    userId: String(userId),
    currency,
    amount: Math.abs(Math.trunc(Number(amount) || 0)),
    signedAmount: Math.trunc(Number(signedAmount) || 0),
    balanceAfter: Math.trunc(Number(balanceAfter) || 0),
    direction,
    reason: reason || direction,
    meta: meta && typeof meta === 'object' ? meta : {},
    createdAt: new Date().toISOString(),
  };
  return economyStore.appendTransaction(entry);
}

function addCoins(userId, session, amount, reason, meta = {}) {
  if (!session) {
    return { ok: false, error: 'no_session' };
  }
  const value = Math.floor(Number(amount) || 0);
  const balance = ensureCoins(session);
  if (value <= 0) {
    return { ok: false, error: 'invalid_amount', balance };
  }

  session.coins = balance + value;
  const transaction = recordTransaction({
    userId: resolveUserId(userId, session),
    amount: value,
    signedAmount: value,
    balanceAfter: session.coins,
    direction: 'credit',
    reason,
    meta,
  });

  return { ok: true, balance: session.coins, amount: value, transaction };
}

function spendCoins(userId, session, amount, reason, meta = {}) {
  if (!session) {
    return { ok: false, error: 'no_session' };
  }
  const value = Math.floor(Number(amount) || 0);
  const balance = ensureCoins(session);
  if (value <= 0) {
    return { ok: false, error: 'invalid_amount', balance };
  }
  if (balance < value) {
    return {
      ok: false,
      error: 'insufficient',
      balance,
      cost: value,
      message: `Недостатньо монет. У тебе ${balance} 🪙.`,
    };
  }

  session.coins = balance - value;
  const transaction = recordTransaction({
    userId: resolveUserId(userId, session),
    amount: value,
    signedAmount: -value,
    balanceAfter: session.coins,
    direction: 'debit',
    reason,
    meta,
  });

  return { ok: true, balance: session.coins, amount: value, transaction };
}

function applyGameDelta(userId, session, delta, reason, meta = {}) {
  if (!session) {
    return { ok: false, error: 'no_session' };
  }

  const xpBefore = session.xp;
  const levelBefore = session.level;
  const amount = Math.trunc(Number(delta) || 0);
  let result;

  if (amount > 0) {
    result = addCoins(userId, session, amount, reason, meta);
  } else if (amount < 0) {
    result = spendCoins(userId, session, Math.abs(amount), reason, meta);
  } else {
    result = { ok: true, balance: ensureCoins(session), amount: 0, skipped: true };
  }

  session.xp = xpBefore;
  session.level = levelBefore;
  return result;
}

function grantLearningReward(userId, session, { xp = 0, coins = 0, reason = 'learning', meta = {} } = {}) {
  if (!session) {
    return { ok: false, error: 'no_session' };
  }

  const xpAmount = Math.trunc(Number(xp) || 0);
  const coinAmount = Math.trunc(Number(coins) || 0);
  let xpResult = null;

  if (xpAmount !== 0) {
    xpResult = rankService.applyXpChange(session, xpAmount, config);
    if (xpAmount > 0) {
      leaderboardService.recordXpChange(session, xpAmount);
    }
  }

  let coinResult = null;
  if (coinAmount > 0) {
    coinResult = addCoins(userId, session, coinAmount, reason, meta);
  }

  return {
    ok: true,
    xpResult,
    coinResult,
    xp: session.xp || 0,
    coins: ensureCoins(session),
  };
}

function listTransactions(userId) {
  return economyStore.listTransactions(userId);
}

module.exports = {
  ensureCoins,
  learningCoinsForXp,
  recordTransaction,
  addCoins,
  spendCoins,
  applyGameDelta,
  grantLearningReward,
  listTransactions,
};
