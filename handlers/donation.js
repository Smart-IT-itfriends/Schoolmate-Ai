const premiumService = require('../services/premiumService');

const DONATE_BUTTON = '💛 Підтримати проєкт';

function donationKeyboard() {
  return {
    inline_keyboard: [
      [{ text: '⭐ Підтримати Зірками', callback_data: 'donate:stars' }],
      [{ text: '💳 Картка / Банка', callback_data: 'donate:card' }],
    ],
  };
}

function isDonateMenuText(text) {
  return text === DONATE_BUTTON;
}

async function showDonationMenu(bot, chatId) {
  await bot.sendMessage(
    chatId,
    '💛 <b>Підтримка SchoolMate</b>\n\nМожна подякувати Зірками Telegram або переказом на картку / банку.',
    {
      parse_mode: 'HTML',
      reply_markup: donationKeyboard(),
    }
  );
}

function cardMessage(config) {
  const card = String(config?.premium?.donationCardText || process.env.DONATION_CARD_TEXT || '').trim();
  const url = String(config?.premium?.donationUrl || process.env.DONATION_URL || '').trim();
  const lines = ['💳 <b>Картка / Банка</b>'];
  if (card) {
    lines.push('', card);
  }
  if (url) {
    lines.push('', url);
  }
  if (!card && !url) {
    lines.push('', 'Реквізити ще не налаштовані. Напиши в підтримку, якщо хочеш допомогти переказом.');
  }
  return lines.join('\n');
}

async function handleDonationCallback(bot, query, config) {
  const data = String(query.data || '');
  if (!data.startsWith('donate:')) {
    return false;
  }
  const chatId = query.message?.chat?.id || query.from.id;
  await bot.answerCallbackQuery(query.id);
  if (data === 'donate:stars') {
    await premiumService.sendDonationInvoice(bot, chatId, query.from.id);
    return true;
  }
  if (data === 'donate:card') {
    await bot.sendMessage(chatId, cardMessage(config), { parse_mode: 'HTML' });
    return true;
  }
  return false;
}

module.exports = {
  DONATE_BUTTON,
  donationKeyboard,
  isDonateMenuText,
  showDonationMenu,
  cardMessage,
  handleDonationCallback,
};
