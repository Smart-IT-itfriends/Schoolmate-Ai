const economyService = require('../services/economyService');

function buildHistoryKeyboard(page, pageCount) {
  const rows = [];

  if (pageCount > 1) {
    const nav = [];
    if (page > 1) {
      nav.push({ text: '◀️', callback_data: `economy:history:${page - 1}` });
    }
    nav.push({ text: `${page}/${pageCount}`, callback_data: 'economy:noop' });
    if (page < pageCount) {
      nav.push({ text: '▶️', callback_data: `economy:history:${page + 1}` });
    }
    rows.push(nav);
  }

  rows.push([{ text: '💰 Оновити баланс', callback_data: 'economy:wallet' }]);
  rows.push([{ text: '⬅️ Закрити', callback_data: 'economy:close' }]);

  return { inline_keyboard: rows };
}

function showWallet(bot, chatId, userId, session) {
  const balanceLine = economyService.buildBalanceWidget(session);
  const xpStats = require('../services/rankService').calculateLevel(session.xp || 0, require('../config'));

  const text = [
    '💰 <b>Мій гаманець</b>',
    '',
    balanceLine,
    '',
    `🎖 Рівень: <b>${xpStats.currentLevel}</b> · ${xpStats.rankBadge} ${xpStats.currentRankTitle}`,
    '',
    '⭐ <i>Telegram Stars</i> — донатна валюта для підтримки проєкту та Premium.',
    'XP — основна ігрова валюта за навчання та активність.',
  ].join('\n');

  return bot.sendMessage(chatId, text, {
    parse_mode: 'HTML',
    reply_markup: {
      inline_keyboard: [
        [{ text: '📜 Історія транзакцій', callback_data: 'economy:history:1' }],
        [{ text: '⬅️ Закрити', callback_data: 'economy:close' }],
      ],
    },
  });
}

function showTransactionHistory(bot, chatId, userId, page = 1) {
  const history = economyService.buildHistoryMessage(userId, page);

  return bot.sendMessage(chatId, history.text, {
    parse_mode: 'HTML',
    reply_markup: buildHistoryKeyboard(history.page, history.pageCount),
  });
}

async function sendEconomyToast(bot, chatId, result) {
  if (!result?.success || result.duplicate || !result.notification) {
    return null;
  }

  try {
    const message = await bot.sendMessage(chatId, result.notification, {
      parse_mode: 'HTML',
    });

    setTimeout(() => {
      bot.deleteMessage(chatId, message.message_id).catch(() => {});
    }, 4500);

    return message;
  } catch {
    return null;
  }
}

function isWalletMenuText(text) {
  const { matchesMenuText } = require('../services/menuText');
  return matchesMenuText(text, '💰 Гаманець') || matchesMenuText(text, '📜 Історія');
}

function handleCallback(bot, query, deps) {
  const data = query.data || '';
  if (!data.startsWith('economy:')) {
    return false;
  }

  const chatId = query.message?.chat?.id;
  const userId = query.from?.id;
  if (!chatId || !userId) {
    return true;
  }

  const { getSession, saveSession } = deps;
  const session = getSession(userId);

  if (!session || session.step !== 'completed') {
    bot.answerCallbackQuery(query.id, { text: 'Спочатку пройди реєстрацію (/start)' });
    return true;
  }

  if (data === 'economy:noop' || data === 'economy:close') {
    bot.answerCallbackQuery(query.id);
    if (data === 'economy:close') {
      bot.deleteMessage(chatId, query.message.message_id).catch(() => {});
    }
    return true;
  }

  if (data === 'economy:wallet') {
    bot.answerCallbackQuery(query.id);
    showWallet(bot, chatId, userId, session);
    return true;
  }

  const historyMatch = data.match(/^economy:history:(\d+)$/);
  if (historyMatch) {
    bot.answerCallbackQuery(query.id);
    const page = Number(historyMatch[1]) || 1;
    bot.deleteMessage(chatId, query.message.message_id).catch(() => {});
    showTransactionHistory(bot, chatId, userId, page);
    return true;
  }

  bot.answerCallbackQuery(query.id);
  return true;
}

module.exports = {
  showWallet,
  showTransactionHistory,
  sendEconomyToast,
  isWalletMenuText,
  handleCallback,
};
