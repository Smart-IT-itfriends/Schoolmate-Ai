/**
 * Premium access helpers.
 * Premium is enabled for all users.
 * Legacy helpers (PREMIUM_USER_IDS / session.isPremium) are kept for compatibility.
 */
const config = require('../config');
const userService = require('./userService');
const rankService = require('./rankService');
const economyService = require('./economyService');
const analyticsService = require('./analyticsService');

const locks = new Map();

function parsePremiumIds() {
  const raw = process.env.PREMIUM_USER_IDS || '';
  return new Set(
    raw
      .split(',')
      .map((id) => id.trim())
      .filter(Boolean)
  );
}

function isPremium(session, userId) {
  // Prefer explicit session field if present
  try {
    const now = Date.now();
    const until = session && (session.premiumUntil || session.premium_until);
    if (until && Date.parse(until) > now) {
      return true;
    }

    // Fallback to env-specified premium user IDs
    const ids = parsePremiumIds();
    if (ids.has(String(userId))) return true;
  } catch (e) {
    // ignore parse errors
  }

  return false;
}

function getProducts() {
  return (config.premium && config.premium.products) || [];
}

async function purchaseProduct(userId, productId) {
  if (locks.get(userId)) {
    return { success: false, error: 'in_progress' };
  }

  locks.set(userId, true);
  try {
    const users = userService.loadUsers();
    const userKey = String(userId);
    const session = users[userKey] || {};

    const products = getProducts();
    const product = products.find((p) => p.id === productId);
    if (!product) {
      return { success: false, error: 'not_found' };
    }
    if (product.stars) {
      return { success: false, error: 'stars_only' };
    }
    if (product.donation || !product.cost) {
      return { success: false, error: 'not_purchasable' };
    }

    session.xp = Number.isFinite(session.xp) ? session.xp : 0;
    if (session.xp < product.cost) {
      return { success: false, error: 'insufficient', needed: product.cost, balance: session.xp };
    }

    const xpResult = rankService.applyXpChange(session, -product.cost, config);

    // Compute premiumUntil (extend if active)
    const now = Date.now();
    const existingUntil = session.premiumUntil ? Date.parse(session.premiumUntil) : 0;
    const base = existingUntil > now ? existingUntil : now;
    const newUntil = new Date(base + product.days * 24 * 60 * 60 * 1000).toISOString();
    session.premiumUntil = newUntil;

    userService.saveSession(userId, session, { levelBefore: xpResult.oldLevel });

    return { success: true, session, product, newXp: session.xp, premiumUntil: newUntil };
  } catch (err) {
    return { success: false, error: 'server_error', details: err.message };
  } finally {
    locks.delete(userId);
  }
}

function extendPremiumUntil(currentUntil, days, now = Date.now()) {
  const safeDays = Math.max(1, Math.trunc(Number(days) || 0));
  const existing = currentUntil ? Date.parse(currentUntil) : 0;
  const base = Number.isFinite(existing) && existing > now ? existing : now;
  return new Date(base + safeDays * 24 * 60 * 60 * 1000).toISOString();
}

function starsPrice() {
  const value = Number(config.premium?.starsPrice);
  return Number.isInteger(value) && value > 0 ? value : 100;
}

function donationStarsPrice() {
  const value = Number(config.premium?.donationStarsPrice);
  return Number.isInteger(value) && value > 0 ? value : 50;
}

function premiumPayload(userId) {
  return `premium30:${userId}`;
}

function donationPayload(userId) {
  return `donate:${userId}`;
}

function findStarsCharge(chargeId) {
  if (!chargeId) {
    return null;
  }
  return economyService.listTransactions().find((entry) => entry?.meta?.chargeId === chargeId) || null;
}

async function sendPremiumInvoice(bot, chatId, userId) {
  const price = starsPrice();
  await bot.sendInvoice(
    chatId,
    'Premium 30 днів',
    'SchoolMate Premium на 30 днів: фото, голос, відео і 100 AI-запитів на день.',
    premiumPayload(userId),
    '',
    'XTR',
    [{ label: 'Premium 30 днів', amount: price }]
  );
  return price;
}

async function sendDonationInvoice(bot, chatId, userId) {
  const price = donationStarsPrice();
  await bot.sendInvoice(
    chatId,
    'Підтримка SchoolMate',
    'Дякуємо, що підтримуєш шкільний бот.',
    donationPayload(userId),
    '',
    'XTR',
    [{ label: 'Підтримка', amount: price }]
  );
  return price;
}

function applySuccessfulPayment({ userId, payment, session, now = Date.now() } = {}) {
  if (!payment || payment.currency !== 'XTR') {
    return { ok: false, error: 'unsupported_currency' };
  }

  const chargeId = payment.telegram_payment_charge_id || null;
  if (findStarsCharge(chargeId)) {
    return { ok: true, duplicate: true, session, premiumUntil: session?.premiumUntil || null };
  }

  const payload = String(payment.invoice_payload || '');
  const isPremiumPurchase = payload.startsWith('premium30:');
  const amount = Math.max(0, Math.trunc(Number(payment.total_amount) || 0));
  let premiumUntil = session?.premiumUntil || null;

  if (isPremiumPurchase && session) {
    premiumUntil = extendPremiumUntil(session.premiumUntil, 30, now);
    session.premiumUntil = premiumUntil;
    userService.saveSession(userId, session);
  }

  const transaction = economyService.recordTransaction({
    userId,
    amount,
    signedAmount: -amount,
    balanceAfter: Number.isFinite(session?.coins) ? session.coins : 0,
    direction: 'debit',
    reason: isPremiumPurchase ? 'premium_purchase' : 'donation',
    currency: 'stars',
    meta: {
      chargeId,
      payload,
      currency: 'XTR',
    },
  });

  if (isPremiumPurchase) {
    analyticsService.trackEvent(userId, 'premium_purchased', {
      days: 30,
      amount,
      chargeId,
    });
  }

  return {
    ok: true,
    duplicate: false,
    premium: isPremiumPurchase,
    premiumUntil,
    transaction,
    session,
  };
}

module.exports = {
  isPremium,
  setPremium: (session, value) => {
    if (!session) return session;
    session.isPremium = Boolean(value);
    return session;
  },
  parsePremiumIds,
  getProducts,
  purchaseProduct,
  extendPremiumUntil,
  starsPrice,
  donationStarsPrice,
  premiumPayload,
  donationPayload,
  sendPremiumInvoice,
  sendDonationInvoice,
  applySuccessfulPayment,
};
