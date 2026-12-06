const { askAI } = require('../services/aiService');
const rankService = require('../services/rankService');
const userService = require('../services/userService');
const aiCacheService = require('../services/aiCacheService');
const aiQuotaService = require('../services/aiQuotaService');
const premiumService = require('../services/premiumService');
const { backKeyboard, getActionKeyboard } = require('../keyboards');

const TELEGRAM_TEXT_LIMIT = 4096;
const CREATE_BUTTON_PREFIX = '➕ Створити шпаргалку';

function escapeHtml(text) {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getCost(config) {
  return Number(config.cheatsheet?.cost || 500);
}

function createButtonLabel(config) {
  return `${CREATE_BUTTON_PREFIX} (${getCost(config)} XP)`;
}

function ensureCheatsheets(session) {
  if (!Array.isArray(session.cheatsheets)) {
    session.cheatsheets = [];
  }
  return session.cheatsheets;
}

function addCheatsheet(session, topic, content, subject) {
  ensureCheatsheets(session);
  session.cheatsheets.push({
    id: Date.now().toString(),
    topic,
    subject: subject || null,
    createdAt: new Date().toISOString(),
    content,
  });
}

function formatDate(isoString) {
  if (!isoString) {
    return '—';
  }
  return new Date(isoString).toLocaleDateString('uk-UA', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function myCheatsheetsKeyboard(config) {
  return {
    reply_markup: {
      keyboard: [[createButtonLabel(config)], ['⬅️ Повернутися в меню']],
      resize_keyboard: true,
    },
  };
}

function splitMessage(text, limit = TELEGRAM_TEXT_LIMIT - 80) {
  const chunks = [];
  let remaining = String(text || '');
  while (remaining.length > limit) {
    let cut = remaining.lastIndexOf('\n', limit);
    if (cut < limit * 0.5) {
      cut = limit;
    }
    chunks.push(remaining.slice(0, cut));
    remaining = remaining.slice(cut).trimStart();
  }
  if (remaining) {
    chunks.push(remaining);
  }
  return chunks.length ? chunks : [''];
}

async function sendCheatsheetBody(bot, chatId, headerHtml, content, keyboard) {
  const safeHeader = headerHtml;
  const safeBody = escapeHtml(content);
  const full = `${safeHeader}\n\n${safeBody}`;
  const chunks = splitMessage(full);

  for (let i = 0; i < chunks.length; i += 1) {
    const isLast = i === chunks.length - 1;
    await bot.sendMessage(chatId, chunks[i], {
      parse_mode: 'HTML',
      ...(isLast ? keyboard : {}),
    });
  }
}

async function showMyCheatsheets(bot, chatId, session, config) {
  ensureCheatsheets(session);
  const items = session.cheatsheets.slice().reverse();
  const keyboard = myCheatsheetsKeyboard(config);

  if (!items.length) {
    await bot.sendMessage(
      chatId,
      config.messages.cheatsheetListEmpty.replace('{cost}', getCost(config)),
      { parse_mode: 'HTML', ...keyboard }
    );
    return;
  }

  await bot.sendMessage(
    chatId,
    config.messages.cheatsheetMyListIntro
      .replace('{count}', String(items.length))
      .replace('{cost}', String(getCost(config))),
    { parse_mode: 'HTML', ...keyboard }
  );

  for (let i = 0; i < items.length; i += 1) {
    const item = items[i];
    const subjectLine = item.subject
      ? `📚 <b>Предмет:</b> ${escapeHtml(item.subject)}\n`
      : '';
    const header = [
      `📄 <b>Шпаргалка ${i + 1} з ${items.length}</b>`,
      subjectLine,
      `📌 <b>Тема:</b> ${escapeHtml(item.topic)}`,
      `🗓 ${formatDate(item.createdAt)}`,
    ].join('\n');

    await sendCheatsheetBody(bot, chatId, header, item.content || '', {});
  }

  await bot.sendMessage(chatId, config.messages.cheatsheetListFooter, {
    parse_mode: 'HTML',
    ...keyboard,
  });
}

function isCreateCheatsheetText(text, config) {
  return text === createButtonLabel(config);
}

function isMyCheatsheetsText(text) {
  return text === '📂 Мої шпаргалки';
}

async function startCreateCheatsheet(bot, chatId, userStates, config) {
  userStates[chatId] = 'cheatsheet_ask_subject';
  await bot.sendMessage(chatId, config.messages.cheatsheetAskSubject.replace('{cost}', getCost(config)), {
    parse_mode: 'HTML',
    ...backKeyboard,
  });
}

function getCheatsheetLimits(config) {
  const sheet = config.cheatsheet || {};
  return {
    maxChars: Number(sheet.maxChars) > 0 ? Number(sheet.maxChars) : 650,
    maxLines: Number(sheet.maxLines) > 0 ? Number(sheet.maxLines) : 14,
    maxBulletPoints: Number(sheet.maxBulletPoints) > 0 ? Number(sheet.maxBulletPoints) : 8,
  };
}

function compactCheatsheetText(raw, config) {
  const { maxChars, maxLines } = getCheatsheetLimits(config);
  let text = String(raw || '')
    .replace(/\r\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  const lines = text.split('\n').map((line) => line.trim()).filter(Boolean);
  let trimmedLines = lines.slice(0, maxLines);
  text = trimmedLines.join('\n');

  if (text.length > maxChars) {
    const cut = text.slice(0, maxChars);
    const lastBreak = cut.lastIndexOf('\n');
    text = (lastBreak > maxChars * 0.4 ? cut.slice(0, lastBreak) : cut).trimEnd();
    if (!text.endsWith('…')) {
      text += '…';
    }
  }

  return text;
}

function buildCheatsheetPrompt(topic, subject, config) {
  const { maxChars, maxLines, maxBulletPoints } = getCheatsheetLimits(config);

  return [
    'Ти складаєш УЛЬТРАКОРОТКУ шкільну шпаргалку українською — як маленький аркуш, який учень сфотографує телефоном.',
    subject ? `Предмет: ${subject}.` : '',
    `Тема: ${topic}`,
    '',
    'СУВОРІ ПРАВИЛА:',
    `- Максимум ${maxLines} рядків і ~${maxChars} символів загалом.`,
    `- Не більше ${maxBulletPoints} пунктів (маркер «•»).`,
    '- Лише найважливіше: формули, правила, дати, ключові терміни.',
    '- Кожен пункт — 1 короткий рядок (до ~70 символів).',
    '- Можна скорочення (напр. «т.д.», «=», «→»).',
    '- БЕЗ вступу, висновку, пояснень «що таке…», без markdown і заголовків ##.',
    '- Перший рядок — лише тема одним коротким реченням (до 50 символів).',
    '- Формат: перший рядок, далі порожній рядок, далі пункти «• …».',
    '- Якщо тема широка — обери 5–8 найкритичніших фактів, не намагайся охопити все.',
  ]
    .filter(Boolean)
    .join('\n');
}

async function handleCheatsheetTopic(topic, subject, session, config) {
  const prompt = buildCheatsheetPrompt(topic, subject, config);
  const raw = await askAI(prompt);
  return compactCheatsheetText(raw, config);
}

async function resolveCheatsheetContent(topic, subject, session, config, userId, hooks = {}) {
  const grade = Number(session?.class) || Number(session?.grade) || 0;
  const cached = aiCacheService.lookup({
    grade,
    subject,
    topic,
    contentType: 'cheatsheet',
  });
  if (cached?.response) {
    return { text: cached.response, fromCache: true };
  }

  const quota = aiQuotaService.consumeText({
    userId,
    isPremium: premiumService.isPremium(session, userId),
    config,
  });
  if (!quota.allowed) {
    return { limited: true, quota };
  }

  if (typeof hooks.beforeGenerate === 'function') {
    await hooks.beforeGenerate();
  }

  try {
    const text = await handleCheatsheetTopic(topic, subject, session, config);
    aiCacheService.store({
      grade,
      subject,
      topic,
      contentType: 'cheatsheet',
      response: text,
    });
    return { text, fromCache: false };
  } catch (error) {
    aiQuotaService.refundText({ userId, config });
    throw error;
  }
}

async function finishCheatsheetCreation(bot, chatId, userId, session, userStates, config, saveSession, topicText) {
  const cost = getCost(config);
  const draft = session.cheatsheetDraft || {};
  const subject = String(draft.subject || '').trim();
  const topic = String(topicText || '').trim();

  if (topic.length < 2) {
    await bot.sendMessage(chatId, config.messages.cheatsheetTopicTooShort, {
      parse_mode: 'HTML',
      ...backKeyboard,
    });
    return;
  }

  if ((session.xp || 0) < cost) {
    delete session.cheatsheetDraft;
    delete userStates[chatId];
    saveSession(userId, session);
    await bot.sendMessage(chatId, config.messages.cheatsheetInsufficientXp.replace('{cost}', cost), {
      parse_mode: 'HTML',
      ...getActionKeyboard(session),
    });
    return;
  }

  let resolved;
  try {
    resolved = await resolveCheatsheetContent(topic, subject, session, config, userId, {
      beforeGenerate: () => bot.sendMessage(chatId, config.messages.cheatsheetGenerating, { parse_mode: 'HTML' }),
    });
  } catch (error) {
    userStates[chatId] = 'subject_selected';
    delete session.cheatsheetDraft;
    saveSession(userId, session);
    console.error('Cheatsheet creation error:', error);
    await bot.sendMessage(chatId, config.messages.cheatsheetGenerateError || 'Не вдалося створити шпаргалку.', {
      parse_mode: 'HTML',
      ...getActionKeyboard(session),
    });
    return;
  }

  if (resolved.limited) {
    delete session.cheatsheetDraft;
    userStates[chatId] = 'subject_selected';
    saveSession(userId, session);
    await bot.sendMessage(chatId, resolved.quota.message, {
      parse_mode: 'HTML',
      ...(resolved.quota.keyboard || {}),
    });
    return;
  }

  try {
    if (resolved.fromCache) {
      await bot.sendMessage(chatId, config.messages.explainCached || '⚡ Відповідь із бази знань', {
        parse_mode: 'HTML',
      });
    }
    const cheatsheetContent = resolved.text;
    const oldLevel = session.level || rankService.calculateLevel(session.xp || 0, config).currentLevel;
    rankService.applyXpChange(session, -cost, config);
    userService.recordCheatsheetCreated(session);
    addCheatsheet(session, topic, cheatsheetContent, subject);
    delete session.cheatsheetDraft;
    saveSession(userId, session, { levelBefore: oldLevel });
    userStates[chatId] = 'subject_selected';

    const subjectLabel = subject ? ` (${escapeHtml(subject)})` : '';
    await sendCheatsheetBody(
      bot,
      chatId,
      `✅ ${config.messages.cheatsheetCreated}\n\n📄 <b>Шпаргалка${subjectLabel}: ${escapeHtml(topic)}</b>`,
      cheatsheetContent,
      getActionKeyboard(session)
    );
  } catch (error) {
    userStates[chatId] = 'subject_selected';
    delete session.cheatsheetDraft;
    saveSession(userId, session);
    console.error('Cheatsheet creation error:', error);
    await bot.sendMessage(chatId, config.messages.cheatsheetGenerateError || 'Не вдалося створити шпаргалку.', {
      parse_mode: 'HTML',
      ...getActionKeyboard(session),
    });
  }
}

async function handleCheatsheetMessage(bot, chatId, userId, text, session, userStates, config, saveSession) {
  const state = userStates[chatId];
  if (state !== 'cheatsheet_ask_subject' && state !== 'cheatsheet_ask_topic') {
    return false;
  }

  if (text === '⬅️ Повернутися в меню') {
    delete session.cheatsheetDraft;
    delete userStates[chatId];
    saveSession(userId, session);
    return 'cancelled';
  }

  if (state === 'cheatsheet_ask_subject') {
    const subject = text.trim();
    if (subject.length < 2) {
      await bot.sendMessage(chatId, config.messages.cheatsheetSubjectTooShort, { parse_mode: 'HTML', ...backKeyboard });
      return true;
    }

    session.cheatsheetDraft = { subject };
    saveSession(userId, session);
    userStates[chatId] = 'cheatsheet_ask_topic';
    await bot.sendMessage(
      chatId,
      config.messages.cheatsheetAskTopicStep
        .replace('{subject}', escapeHtml(subject))
        .replace('{cost}', String(getCost(config))),
      { parse_mode: 'HTML', ...backKeyboard }
    );
    return true;
  }

  if (state === 'cheatsheet_ask_topic') {
    await finishCheatsheetCreation(bot, chatId, userId, session, userStates, config, saveSession, text);
    return true;
  }

  return false;
}

function clearCheatsheetDraft(chatId, userId, session, userStates, saveSession) {
  const state = userStates[chatId];
  if (state === 'cheatsheet_ask_subject' || state === 'cheatsheet_ask_topic') {
    delete session.cheatsheetDraft;
    delete userStates[chatId];
    saveSession(userId, session);
  }
}

module.exports = {
  ensureCheatsheets,
  addCheatsheet,
  showMyCheatsheets,
  startCreateCheatsheet,
  handleCheatsheetMessage,
  clearCheatsheetDraft,
  isCreateCheatsheetText,
  isMyCheatsheetsText,
  createButtonLabel,
  handleCheatsheetTopic,
  compactCheatsheetText,
  getCheatsheetLimits,
};
