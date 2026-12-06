const xpShopService = require('../services/xpShopService');
const { rewardsKeyboard } = require('../keyboards');

function escapeHtml(text) {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function coinBalance(session) {
  return Number.isFinite(session?.coins) ? session.coins : 0;
}

function isShopMenuText(text) {
  return text === '🛒 Магазин XP' || text === '🛒 Магазин';
}

function buildCategoryKeyboard() {
  const categories = xpShopService.getShopConfig().categories || [];
  const rows = categories.map((cat) => [
    {
      text: `${cat.emoji} ${cat.title}`,
      callback_data: `shop:cat:${cat.id}`,
    },
  ]);
  rows.push([{ text: '🎒 Моя колекція', callback_data: 'shop:inventory' }]);
  rows.push([{ text: '⬅️ Закрити', callback_data: 'shop:close' }]);
  return { inline_keyboard: rows };
}

function buildProductKeyboard(categoryId) {
  const products = xpShopService.getProducts(categoryId);
  const rows = products.map((p) => [
    {
      text: `${p.label} — ${p.cost} 🪙`,
      callback_data: `shop:buy:${p.id}`,
    },
  ]);
  rows.push([{ text: '⬅️ Назад', callback_data: 'shop:home' }]);
  return { inline_keyboard: rows };
}

function showShopHome(bot, chatId, session, config) {
  const balance = coinBalance(session);
  const text = config.messages.xpShopIntro.replace('{balance}', String(balance));
  return bot.sendMessage(chatId, text, {
    parse_mode: 'HTML',
    reply_markup: buildCategoryKeyboard(),
  });
}

function showCategory(bot, chatId, session, config, categoryId) {
  const categories = xpShopService.getShopConfig().categories || [];
  const cat = categories.find((c) => c.id === categoryId);
  const title = cat ? `${cat.emoji} ${cat.title}` : categoryId;
  const balance = coinBalance(session);
  const text = config.messages.xpShopCategory
    .replace('{title}', title)
    .replace('{balance}', String(balance));
  return bot.sendMessage(chatId, text, {
    parse_mode: 'HTML',
    reply_markup: buildProductKeyboard(categoryId),
  });
}

function showInventory(bot, chatId, session, config) {
  xpShopService.ensureInventory(session);
  const summary = xpShopService.buildInventorySummary(session);
  let text = config.messages.xpShopInventory
    .replace('{hints}', String(summary.hints))
    .replace('{cards}', String(summary.cards))
    .replace('{badge}', summary.badge)
    .replace('{stickers}', escapeHtml(summary.stickers));

  if (summary.cardsList.length) {
    const lines = summary.cardsList
      .slice(-12)
      .map((c) => `• ${escapeHtml(c.title)} <i>(${escapeHtml(c.rarity)})</i>`)
      .join('\n');
    text += `\n\n<b>Картки:</b>\n${lines}`;
  }

  const rows = [[{ text: '⬅️ До магазину', callback_data: 'shop:home' }]];
  if (xpShopService.getActiveStickerPack(session)) {
    rows.unshift([{ text: '🎨 Надіслати фірмовий стікер', callback_data: 'shop:stickers' }]);
  }

  return bot.sendMessage(chatId, text, {
    parse_mode: 'HTML',
    reply_markup: { inline_keyboard: rows },
  });
}

async function sendStickerMenu(bot, chatId, session) {
  const packId = xpShopService.getActiveStickerPack(session);
  const product = xpShopService.getStickerPackProduct(packId);
  if (!product) {
    await bot.sendMessage(chatId, '❌ Стікер-пак не знайдено.');
    return;
  }

  const fileIds = product.stickerFileIds || [];
  const emojis = product.fallbackEmojis || ['🎓', '✨', '🚀'];
  const rows = [];

  if (fileIds.length) {
    fileIds.slice(0, 6).forEach((fileId, index) => {
      rows.push([{ text: `Стікер ${index + 1}`, callback_data: `shop:sticker:${index}` }]);
    });
  } else {
    emojis.forEach((emoji, index) => {
      rows.push([{ text: `${emoji} SchoolMate`, callback_data: `shop:sticker:${index}` }]);
    });
  }
  rows.push([{ text: '⬅️ Назад', callback_data: 'shop:inventory' }]);

  await bot.sendMessage(chatId, '🎨 Обери фірмовий стікер SchoolMate:', {
    reply_markup: { inline_keyboard: rows },
  });
}

async function sendStickerByIndex(bot, chatId, session, index) {
  const packId = xpShopService.getActiveStickerPack(session);
  const product = xpShopService.getStickerPackProduct(packId);
  if (!product) {
    return;
  }

  const fileIds = product.stickerFileIds || [];
  if (fileIds[index]) {
    await bot.sendSticker(chatId, fileIds[index]);
    return;
  }

  const emojis = product.fallbackEmojis || ['🎓'];
  const emoji = emojis[index] || emojis[0] || '🎓';
  await bot.sendMessage(chatId, `${emoji} <b>SchoolMate</b> — тримай настрій для навчання!`, {
    parse_mode: 'HTML',
  });
}

function formatGrantMessage(config, product, granted, balance) {
  const parts = [
    config.messages.xpShopSuccess
      .replace('{label}', product.label)
      .replace('{balance}', String(balance)),
  ];

  if (granted.hints) {
    parts.push(`💡 +${granted.hints} підказок у тестах`);
  }
  if (granted.cards?.length) {
    const lines = granted.cards.map((c) =>
      config.messages.xpShopCardAdded
        .replace('{title}', c.title)
        .replace('{rarity}', c.rarity)
    );
    parts.push(lines.join('\n'));
  }
  if (granted.emojiPack) {
    const badge = xpShopService.getProfileBadge({
      xpShop: { activeEmojiPack: granted.emojiPack, ownedEmojiPacks: [granted.emojiPack] },
    });
    const packProduct = xpShopService.getProduct(product.id);
    parts.push(
      config.messages.xpShopEmojiEquipped.replace('{badge}', packProduct?.profileBadge || badge || '✨')
    );
  }
  if (granted.stickerPack) {
    parts.push(config.messages.xpShopStickerUnlocked);
  }
  if (granted.premiumDays) {
    parts.push(`⭐ Пробний Premium активовано на <b>${granted.premiumDays}</b> дн.`);
  }

  return parts.join('\n\n');
}

async function handleShopCallback(bot, query, session, config) {
  const data = String(query.data || '');
  if (!data.startsWith('shop:')) {
    return false;
  }

  const chatId = query.message?.chat?.id || query.from.id;
  const userId = query.from.id;
  const parts = data.split(':');
  const action = parts[1];

  if (action === 'close') {
    await bot.answerCallbackQuery(query.id);
    await bot.sendMessage(chatId, 'Магазин закрито 👋', rewardsKeyboard);
    return true;
  }

  if (action === 'home') {
    await bot.answerCallbackQuery(query.id);
    await showShopHome(bot, chatId, session, config);
    return true;
  }

  if (action === 'inventory') {
    await bot.answerCallbackQuery(query.id);
    await showInventory(bot, chatId, session, config);
    return true;
  }

  if (action === 'stickers') {
    await bot.answerCallbackQuery(query.id);
    await sendStickerMenu(bot, chatId, session);
    return true;
  }

  if (action === 'sticker') {
    const index = parseInt(parts[2], 10);
    await bot.answerCallbackQuery(query.id);
    await sendStickerByIndex(bot, chatId, session, index);
    return true;
  }

  if (action === 'cat') {
    const categoryId = parts[2];
    await bot.answerCallbackQuery(query.id);
    await showCategory(bot, chatId, session, config, categoryId);
    return true;
  }

  if (action === 'buy') {
    const productId = parts[2];
    const product = xpShopService.getProduct(productId);
    if (!product) {
      await bot.answerCallbackQuery(query.id, { text: 'Товар не знайдено', show_alert: true });
      return true;
    }
    await bot.answerCallbackQuery(query.id);
    const balance = coinBalance(session);
    const text = config.messages.xpShopConfirm
      .replace('{label}', product.label)
      .replace('{cost}', String(product.cost))
      .replace('{balance}', String(balance));
    await bot.sendMessage(chatId, text, {
      parse_mode: 'HTML',
      reply_markup: {
        inline_keyboard: [
          [
            { text: `✅ Купити за ${product.cost} 🪙`, callback_data: `shop:confirm:${productId}` },
            { text: 'Скасувати', callback_data: `shop:cat:${product.category}` },
          ],
        ],
      },
    });
    return true;
  }

  if (action === 'confirm') {
    const productId = parts[2];
    const result = await xpShopService.purchaseProduct(userId, productId);
    if (!result.ok) {
      if (result.error === 'insufficient') {
        await bot.answerCallbackQuery(query.id, {
          text: `Потрібно ${result.cost} монет`,
          show_alert: true,
        });
        await bot.sendMessage(
          chatId,
          config.messages.xpShopInsufficient
            .replace('{cost}', String(result.cost))
            .replace('{balance}', String(result.balance)),
          { parse_mode: 'HTML' }
        );
        return true;
      }
      if (result.error === 'owned') {
        await bot.answerCallbackQuery(query.id, { text: 'Вже куплено', show_alert: true });
        await bot.sendMessage(chatId, config.messages.xpShopOwned, { parse_mode: 'HTML' });
        return true;
      }
      await bot.answerCallbackQuery(query.id, { text: 'Помилка покупки', show_alert: true });
      return true;
    }

    await bot.answerCallbackQuery(query.id, { text: 'Куплено!' });
    const msg = formatGrantMessage(config, result.product, result.granted, result.balance);
    await bot.sendMessage(chatId, msg, { parse_mode: 'HTML', reply_markup: buildCategoryKeyboard() });
    return true;
  }

  return false;
}

module.exports = {
  isShopMenuText,
  showShopHome,
  showInventory,
  handleShopCallback,
};
