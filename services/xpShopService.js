const config = require('../config');
const userService = require('./userService');
const economyService = require('./economyService');
const premiumService = require('./premiumService');

const locks = new Map();

function getShopConfig() {
  return config.xpShop || {};
}

function ensureInventory(session) {
  if (!session) {
    return null;
  }
  if (!session.xpShop || typeof session.xpShop !== 'object') {
    session.xpShop = {
      hintTokens: 0,
      cards: [],
      ownedEmojiPacks: [],
      activeEmojiPack: null,
      ownedStickerPacks: [],
      activeStickerPack: null,
    };
  }
  if (!Number.isFinite(session.xpShop.hintTokens)) {
    session.xpShop.hintTokens = 0;
  }
  if (!Array.isArray(session.xpShop.cards)) {
    session.xpShop.cards = [];
  }
  if (!Array.isArray(session.xpShop.ownedEmojiPacks)) {
    session.xpShop.ownedEmojiPacks = [];
  }
  if (!Array.isArray(session.xpShop.ownedStickerPacks)) {
    session.xpShop.ownedStickerPacks = [];
  }
  return session.xpShop;
}

function getProducts(categoryId) {
  const products = getShopConfig().products || [];
  if (!categoryId) {
    return products;
  }
  return products.filter((p) => p.category === categoryId);
}

function getProduct(productId) {
  return (getShopConfig().products || []).find((p) => p.id === productId) || null;
}

function getCardMeta(cardId) {
  const catalog = getShopConfig().cardCatalog || {};
  return catalog[cardId] || { title: cardId, rarity: 'звичайна', emoji: '🃏' };
}

function pickRandomCards(count) {
  const pool = [...(getShopConfig().cardPackPool || [])];
  const picked = [];
  for (let i = 0; i < count && pool.length; i += 1) {
    const idx = Math.floor(Math.random() * pool.length);
    picked.push(pool.splice(idx, 1)[0]);
  }
  return picked;
}

function hasCard(session, cardId) {
  ensureInventory(session);
  return session.xpShop.cards.some((c) => c.id === cardId);
}

function addCard(session, cardId) {
  ensureInventory(session);
  if (hasCard(session, cardId)) {
    return false;
  }
  const meta = getCardMeta(cardId);
  session.xpShop.cards.push({
    id: cardId,
    title: meta.title,
    rarity: meta.rarity,
    acquiredAt: new Date().toISOString(),
  });
  return true;
}

function getHintTokens(session) {
  ensureInventory(session);
  return session.xpShop.hintTokens || 0;
}

function addHintTokens(session, amount) {
  ensureInventory(session);
  session.xpShop.hintTokens += Math.max(0, Number(amount) || 0);
}

function consumeHintToken(session) {
  ensureInventory(session);
  if (session.xpShop.hintTokens <= 0) {
    return false;
  }
  session.xpShop.hintTokens -= 1;
  return true;
}

function getProfileBadge(session) {
  ensureInventory(session);
  const packId = session.xpShop.activeEmojiPack;
  if (!packId) {
    return '';
  }
  const product = (getShopConfig().products || []).find(
    (p) => p.type === 'emoji_pack' && p.packId === packId
  );
  return product?.profileBadge || '';
}

function getActiveStickerPack(session) {
  ensureInventory(session);
  return session.xpShop.activeStickerPack || session.xpShop.ownedStickerPacks[0] || null;
}

function getStickerPackProduct(packId) {
  return (getShopConfig().products || []).find(
    (p) => p.type === 'sticker_pack' && p.packId === packId
  );
}

function applyProductGrant(session, product) {
  ensureInventory(session);
  const granted = { cards: [], hints: 0, emojiPack: null, stickerPack: null };

  if (product.type === 'hint_pack') {
    addHintTokens(session, product.amount || 0);
    granted.hints = product.amount || 0;
    return granted;
  }

  if (product.type === 'card') {
    const added = addCard(session, product.cardId);
    if (added) {
      const meta = getCardMeta(product.cardId);
      granted.cards.push(meta);
    }
    return granted;
  }

  if (product.type === 'card_pack') {
    const ids = pickRandomCards(product.count || 3);
    ids.forEach((cardId) => {
      if (addCard(session, cardId)) {
        granted.cards.push(getCardMeta(cardId));
      }
    });
    return granted;
  }

  if (product.type === 'emoji_pack') {
    if (!session.xpShop.ownedEmojiPacks.includes(product.packId)) {
      session.xpShop.ownedEmojiPacks.push(product.packId);
    }
    session.xpShop.activeEmojiPack = product.packId;
    granted.emojiPack = product.packId;
    return granted;
  }

  if (product.type === 'premium_days') {
    const days = product.days || 3;
    session.premiumUntil = premiumService.extendPremiumUntil(session.premiumUntil, days);
    granted.premiumDays = days;
    granted.premiumUntil = session.premiumUntil;
    return granted;
  }

  if (product.type === 'sticker_pack') {
    if (!session.xpShop.ownedStickerPacks.includes(product.packId)) {
      session.xpShop.ownedStickerPacks.push(product.packId);
    }
    session.xpShop.activeStickerPack = product.packId;
    granted.stickerPack = product.packId;
    return granted;
  }

  return granted;
}

function isAlreadyOwned(session, product) {
  ensureInventory(session);
  if (product.type === 'card' && hasCard(session, product.cardId)) {
    return true;
  }
  if (product.type === 'emoji_pack' && session.xpShop.ownedEmojiPacks.includes(product.packId)) {
    return true;
  }
  if (product.type === 'sticker_pack' && session.xpShop.ownedStickerPacks.includes(product.packId)) {
    return true;
  }
  return false;
}

async function purchaseProduct(userId, productId) {
  if (locks.get(userId)) {
    return { ok: false, error: 'in_progress' };
  }

  locks.set(userId, true);
  try {
    const product = getProduct(productId);
    if (!product) {
      return { ok: false, error: 'not_found' };
    }

    const session = userService.getSession(userId);
    if (!session) {
      return { ok: false, error: 'no_session' };
    }

    if (product.type === 'card' && isAlreadyOwned(session, product)) {
      return { ok: false, error: 'owned' };
    }
    if (product.type === 'emoji_pack' && isAlreadyOwned(session, product)) {
      return { ok: false, error: 'owned' };
    }
    if (product.type === 'sticker_pack' && isAlreadyOwned(session, product)) {
      return { ok: false, error: 'owned' };
    }

    const balance = economyService.ensureCoins(session);
    if (balance < product.cost) {
      return { ok: false, error: 'insufficient', balance, cost: product.cost };
    }

    const xpBefore = session.xp;
    const coinResult = economyService.spendCoins(userId, session, product.cost, 'shop_purchase', {
      productId: product.id,
      productType: product.type,
    });
    if (!coinResult.ok) {
      return { ok: false, error: coinResult.error || 'insufficient', balance: coinResult.balance, cost: product.cost };
    }
    session.xp = xpBefore;

    const granted = applyProductGrant(session, product);
    userService.saveSession(userId, session);

    return { ok: true, session, product, granted, balance: session.coins };
  } finally {
    locks.delete(userId);
  }
}

function buildInventorySummary(session) {
  ensureInventory(session);
  const badge = getProfileBadge(session) || '—';
  const stickers = session.xpShop.ownedStickerPacks.length
    ? session.xpShop.ownedStickerPacks.join(', ')
    : '—';
  return {
    hints: session.xpShop.hintTokens,
    cards: session.xpShop.cards.length,
    badge,
    stickers,
    cardsList: session.xpShop.cards,
  };
}

module.exports = {
  ensureInventory,
  getProducts,
  getProduct,
  getShopConfig,
  purchaseProduct,
  getHintTokens,
  consumeHintToken,
  getProfileBadge,
  getActiveStickerPack,
  getStickerPackProduct,
  buildInventorySummary,
  getCardMeta,
};
