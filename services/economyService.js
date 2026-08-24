/**
 * Central economy service — unified faucets/sinks for XP and Telegram Stars.
 * All balance mutations should go through credit()/debit() for ACID-like safety
 * and transaction history.
 */
const config = require('../config');
const userService = require('./userService');
const rankService = require('./rankService');
const leaderboardService = require('./leaderboardService');
const transactionStore = require('./transactionStore');

const locks = new Map();

const CURRENCY = {
  XP: 'xp',
  STARS: 'stars',
};

const TYPE = {
  CREDIT: 'credit',
  DEBIT: 'debit',
};

/** Faucets — income categories */
const FAUCET_CATEGORIES = {
  DAILY_CHECKIN: 'daily_checkin',
  DAILY_QUEST: 'daily_quest',
  DAILY_SPIN: 'daily_spin',
  REFERRAL: 'referral',
  ACHIEVEMENT: 'achievement',
  QUEST: 'quest',
  QUIZ: 'quiz',
  DUEL: 'duel',
  DONATION_STARS: 'donation_stars',
  ADMIN_GRANT: 'admin_grant',
  ROULETTE_WIN: 'roulette_win',
  POKER_WIN: 'poker_win',
};

/** Sinks — expense categories */
const SINK_CATEGORIES = {
  PREMIUM: 'premium',
  SHOP: 'shop',
  AI_HINT: 'ai_hint',
  CHEATSHEET: 'cheatsheet',
  FREEZE_ITEM: 'freeze_item',
  ROULETTE_BET: 'roulette_bet',
  POKER_BET: 'poker_bet',
  INACTIVITY_PENALTY: 'inactivity_penalty',
  ADMIN_DEDUCT: 'admin_deduct',
};

const ALL_CATEGORIES = { ...FAUCET_CATEGORIES, ...SINK_CATEGORIES, OTHER: 'other' };

function getEconomyConfig() {
  return config.economy || {};
}

function ensureEconomyFields(session) {
  if (!session) {
    return session;
  }

  if (!session.economy || typeof session.economy !== 'object') {
    session.economy = {};
  }

  if (!Number.isFinite(session.economy.stars)) {
    session.economy.stars = 0;
  }

  session.economy.stars = Math.max(0, Math.floor(session.economy.stars));

  return session;
}

function getXpBalance(session) {
  return rankService.normalizeXp(session?.xp || 0);
}

function getStarsBalance(session) {
  ensureEconomyFields(session);
  return session.economy.stars;
}

function getBalance(userId) {
  const session = userService.getSession(userId);
  if (!session) {
    return null;
  }

  ensureEconomyFields(session);

  return {
    userId: String(userId),
    xp: getXpBalance(session),
    stars: getStarsBalance(session),
    level: session.level || 1,
  };
}

function applyCurrencyChange(session, currency, signedDelta) {
  ensureEconomyFields(session);

  if (currency === CURRENCY.STARS) {
    const before = session.economy.stars;
    const next = before + signedDelta;
    if (next < 0) {
      return { ok: false, error: 'insufficient', balance: before, currency };
    }
    session.economy.stars = Math.floor(next);
    return {
      ok: true,
      balanceAfter: session.economy.stars,
      xpResult: null,
    };
  }

  const before = getXpBalance(session);
  if (signedDelta < 0 && before + signedDelta < 0) {
    return { ok: false, error: 'insufficient', balance: before, currency: CURRENCY.XP };
  }

  const xpResult = rankService.applyXpChange(session, signedDelta, config);
  return {
    ok: true,
    balanceAfter: getXpBalance(session),
    xpResult,
  };
}

function buildNotification(transaction) {
  const cfg = getEconomyConfig();
  const isCredit = transaction.type === TYPE.CREDIT;
  const sign = isCredit ? '+' : '−';
  const currencyLabel = transaction.currency === CURRENCY.STARS ? '⭐' : 'XP';
  const emoji = isCredit ? '💚' : '🔻';
  const template = isCredit
    ? (cfg.messages?.creditToast || '{emoji} {sign}{amount} {currency}\n{description}')
    : (cfg.messages?.debitToast || '{emoji} {sign}{amount} {currency}\n{description}');

  return template
    .replace('{emoji}', emoji)
    .replace('{sign}', sign)
    .replace('{amount}', String(transaction.amount))
    .replace('{currency}', currencyLabel)
    .replace('{description}', transaction.description || transaction.category);
}

function formatTransactionLine(transaction) {
  const isCredit = transaction.type === TYPE.CREDIT;
  const sign = isCredit ? '+' : '−';
  const currencyLabel = transaction.currency === CURRENCY.STARS ? '⭐' : 'XP';
  const colorTag = isCredit ? '🟢' : '🔴';
  const date = new Date(transaction.created_at).toLocaleString('uk-UA', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });

  return `${colorTag} ${date} · ${sign}${transaction.amount} ${currencyLabel} · ${transaction.description || transaction.category}`;
}

function executeMutation(userId, options) {
  const {
    type,
    amount,
    currency = CURRENCY.XP,
    category,
    description = '',
    idempotencyKey = null,
    metadata = {},
    skipLock = false,
    skipSave = false,
    session: existingSession = null,
  } = options;

  const normalizedAmount = Math.abs(Number(amount) || 0);
  if (normalizedAmount <= 0) {
    return { success: false, error: 'invalid_amount' };
  }

  if (!category) {
    return { success: false, error: 'missing_category' };
  }

  if (idempotencyKey) {
    const existing = transactionStore.findByIdempotencyKey(idempotencyKey);
    if (existing) {
      return {
        success: true,
        duplicate: true,
        transaction: existing,
        balanceAfter: existing.balance_after,
        notification: buildNotification(existing),
      };
    }
  }

  if (!skipLock && locks.get(userId)) {
    return { success: false, error: 'in_progress' };
  }

  if (!skipLock) {
    locks.set(userId, true);
  }

  try {
    let session = existingSession;
    let levelBefore;

    if (!session) {
      session = userService.getSession(userId);
    }

    if (!session) {
      return { success: false, error: 'no_session' };
    }

    ensureEconomyFields(session);
    levelBefore = rankService.calculateLevel(session.xp || 0, config).currentLevel;

    const signedDelta = type === TYPE.DEBIT ? -normalizedAmount : normalizedAmount;
    const changeResult = applyCurrencyChange(session, currency, signedDelta);

    if (!changeResult.ok) {
      return {
        success: false,
        error: changeResult.error,
        balance: changeResult.balance,
        currency: changeResult.currency,
      };
    }

    if (type === TYPE.CREDIT && currency === CURRENCY.XP && signedDelta > 0) {
      leaderboardService.recordXpChange(session, signedDelta);
    }

    const transaction = transactionStore.appendTransaction({
      userId,
      amount: normalizedAmount,
      type,
      currency,
      category,
      description,
      balanceAfter: changeResult.balanceAfter,
      idempotencyKey,
      metadata,
    });

    if (!skipSave) {
      userService.saveSession(userId, session, { levelBefore });
    }

    return {
      success: true,
      transaction,
      session,
      balanceAfter: changeResult.balanceAfter,
      xpResult: changeResult.xpResult,
      notification: buildNotification(transaction),
    };
  } finally {
    if (!skipLock) {
      locks.delete(userId);
    }
  }
}

function credit(userId, options) {
  return executeMutation(userId, { ...options, type: TYPE.CREDIT });
}

function debit(userId, options) {
  return executeMutation(userId, { ...options, type: TYPE.DEBIT });
}

function getTransactionHistory(userId, options = {}) {
  return transactionStore.getTransactionsByUser(userId, options);
}

function buildBalanceWidget(session) {
  ensureEconomyFields(session);
  const xp = getXpBalance(session);
  const stars = getStarsBalance(session);
  const cfg = getEconomyConfig();

  return (cfg.messages?.balanceWidget || '💰 <b>Баланс:</b> {xp} XP · {stars} ⭐ Telegram Stars')
    .replace('{xp}', String(xp))
    .replace('{stars}', String(stars));
}

function buildHistoryMessage(userId, page = 1) {
  const history = getTransactionHistory(userId, { page, pageSize: 10 });
  const cfg = getEconomyConfig();

  if (!history.totalCount) {
    return {
      text: cfg.messages?.emptyHistory || '📜 <b>Історія транзакцій</b>\n\nПоки що операцій немає.',
      page: 1,
      pageCount: 1,
    };
  }

  const lines = history.items.map((tx) => formatTransactionLine(tx));
  const header = cfg.messages?.historyHeader || '📜 <b>Історія транзакцій</b>';
  const footer = `\n\nСторінка ${history.page}/${history.pageCount} · всього ${history.totalCount}`;

  return {
    text: [header, '', ...lines, footer].join('\n'),
    page: history.page,
    pageCount: history.pageCount,
  };
}

module.exports = {
  CURRENCY,
  TYPE,
  FAUCET_CATEGORIES,
  SINK_CATEGORIES,
  ALL_CATEGORIES,
  ensureEconomyFields,
  getBalance,
  getXpBalance,
  getStarsBalance,
  credit,
  debit,
  getTransactionHistory,
  formatTransactionLine,
  buildNotification,
  buildBalanceWidget,
  buildHistoryMessage,
  locks,
};
