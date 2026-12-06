const { getActionKeyboard } = require('../keyboards');
const { askAI, askAIConversation } = require('../services/aiService');
const aiCacheService = require('../services/aiCacheService');
const aiQuotaService = require('../services/aiQuotaService');
const premiumService = require('../services/premiumService');

const NEW_TOPIC_BUTTON = '🔄 Почати нову тему';
const HISTORY_LIMIT = 5;
const CONTENT_TYPE = 'explain';

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function trimExplainHistory(history) {
  const clean = (Array.isArray(history) ? history : [])
    .filter((item) => item && (item.role === 'user' || item.role === 'model') && String(item.text || '').trim())
    .map((item) => ({ role: item.role, text: String(item.text).trim() }));
  return clean.slice(-HISTORY_LIMIT);
}

function isExplainState(state) {
  return state === 'explaining_topic' || (state && state.step === 'explaining_topic');
}

function readExplainState(userStates, chatId) {
  const state = userStates?.[chatId];
  if (state === 'explaining_topic') {
    return { step: 'explaining_topic', payload: { explainHistory: [], topic: null } };
  }
  if (state && state.step === 'explaining_topic') {
    const payload = state.payload && typeof state.payload === 'object' ? state.payload : {};
    return {
      step: 'explaining_topic',
      payload: {
        explainHistory: trimExplainHistory(payload.explainHistory),
        topic: payload.topic || null,
        subject: payload.subject || null,
        grade: payload.grade ?? null,
      },
    };
  }
  return null;
}

function explainReplyKeyboard(session) {
  const base = getActionKeyboard(session);
  const rows = base.reply_markup?.keyboard || [['⬅️ Повернутися в меню']];
  return {
    reply_markup: {
      keyboard: [[NEW_TOPIC_BUTTON], ...rows],
      resize_keyboard: true,
    },
  };
}

function gradeOf(session) {
  return Number(session?.class) || Number(session?.grade) || 0;
}

function buildFirstPrompt(topic, session) {
  const subject = session?.selectedSubject ? `Предмет: ${session.selectedSubject}.` : '';
  const grade = gradeOf(session) ? `Клас: ${gradeOf(session)}.` : '';
  return [
    'Поясни тему зрозумілою українською мовою для школяра.',
    subject,
    grade,
    `Тема: ${topic}`,
    'Додай коротке пояснення основних понять і простий приклад.',
  ]
    .filter(Boolean)
    .join('\n');
}

function buildFollowUpMessages({ session, topic, history, followUpText }) {
  const preface = [
    'Ти — шкільний репетитор. Відповідай українською, просто і з прикладом.',
    session?.selectedSubject ? `Предмет: ${session.selectedSubject}.` : '',
    gradeOf(session) ? `Клас: ${gradeOf(session)}.` : '',
    topic ? `Початкова тема: ${topic}.` : '',
    'Учень уточнює попереднє пояснення. Можна просити «поясни простіше» або «дай ще приклад».',
  ]
    .filter(Boolean)
    .join('\n');

  return [
    { role: 'user', text: preface },
    ...trimExplainHistory(history),
    { role: 'user', text: followUpText },
  ];
}

function rememberTurn(userStates, chatId, payload) {
  userStates[chatId] = {
    step: 'explaining_topic',
    payload: {
      explainHistory: trimExplainHistory(payload.explainHistory),
      topic: payload.topic || null,
      subject: payload.subject || null,
      grade: payload.grade ?? null,
    },
  };
}

async function sendLimit(bot, chatId, quota) {
  await bot.sendMessage(chatId, quota.message, {
    parse_mode: 'HTML',
    ...(quota.keyboard || {}),
  });
}

async function handleExplainTopic(bot, chatId, text, session, options = {}) {
  const userStates = options.userStates || bot.userStates || {};
  const userId = options.userId || chatId;
  const config = options.config || {};
  const state = readExplainState(userStates, chatId) || {
    step: 'explaining_topic',
    payload: { explainHistory: [], topic: null },
  };
  const history = trimExplainHistory(state.payload.explainHistory);
  const keyboard = explainReplyKeyboard(session);

  if (text === NEW_TOPIC_BUTTON) {
    rememberTurn(userStates, chatId, { explainHistory: [], topic: null });
    await bot.sendMessage(
      chatId,
      config.messages?.explainNewTopic || '🔄 Починаємо нову тему. Напиши, що пояснити.',
      { parse_mode: 'HTML', ...keyboard }
    );
    return { ok: true, reward: false, reset: true, calledAi: false };
  }

  const followUp = history.length > 0;
  const topic = followUp ? (state.payload.topic || history.find((item) => item.role === 'user')?.text) : text;
  const grade = gradeOf(session);
  const subject = session?.selectedSubject || '';

  if (!followUp && aiCacheService.normalizeTopic(text).length < 2) {
    await bot.sendMessage(chatId, 'Напиши тему трохи докладніше — хоча б два символи.', keyboard);
    rememberTurn(userStates, chatId, state.payload);
    return { ok: false, reward: false, calledAi: false };
  }

  if (!followUp) {
    const cached = aiCacheService.lookup({
      grade,
      subject,
      topic: text,
      contentType: CONTENT_TYPE,
    });
    if (cached) {
      const nextHistory = trimExplainHistory([
        ...history,
        { role: 'user', text },
        { role: 'model', text: cached.response },
      ]);
      rememberTurn(userStates, chatId, { explainHistory: nextHistory, topic: text, subject, grade });
      const subjectLabel = subject ? ` (${escapeHtml(subject)})` : '';
      const cacheNote = config.messages?.explainCached || '⚡ Відповідь із бази знань';
      await bot.sendMessage(
        chatId,
        `📚 <b>Пояснення теми${subjectLabel}: ${escapeHtml(text)}</b>\n${cacheNote}\n\n${escapeHtml(cached.response)}`,
        { parse_mode: 'HTML', ...keyboard }
      );
      return { ok: true, reward: true, fromCache: true, calledAi: false };
    }
  }

  const quota = aiQuotaService.consumeText({
    userId,
    isPremium: premiumService.isPremium(session, userId),
    config,
  });
  if (!quota.allowed) {
    rememberTurn(userStates, chatId, { ...state.payload, explainHistory: history, topic, subject, grade });
    await sendLimit(bot, chatId, quota);
    return { ok: false, reward: false, limited: true, calledAi: false };
  }

  try {
    const waiting = followUp
      ? (config.messages?.explainFollowUp || '⏳ Уточнюю пояснення...')
      : '⏳ Готую пояснення теми...';
    await bot.sendMessage(chatId, waiting);

    const explanation = followUp
      ? await askAIConversation(buildFollowUpMessages({
        session,
        topic,
        history,
        followUpText: text,
      }))
      : await askAI(buildFirstPrompt(text, session));

    if (!followUp) {
      aiCacheService.store({
        grade,
        subject,
        topic: text,
        contentType: CONTENT_TYPE,
        response: explanation,
      });
    }

    const nextHistory = trimExplainHistory([
      ...history,
      { role: 'user', text },
      { role: 'model', text: explanation },
    ]);
    rememberTurn(userStates, chatId, {
      explainHistory: nextHistory,
      topic: topic || text,
      subject,
      grade,
    });

    const subjectLabel = subject ? ` (${escapeHtml(subject)})` : '';
    const title = followUp
      ? `💬 <b>Уточнення${subjectLabel}</b>`
      : `📚 <b>Пояснення теми${subjectLabel}: ${escapeHtml(text)}</b>`;
    await bot.sendMessage(chatId, `${title}\n\n${escapeHtml(explanation)}`, {
      parse_mode: 'HTML',
      ...keyboard,
    });
    return { ok: true, reward: !followUp, fromCache: false, calledAi: true, followUp };
  } catch (error) {
    aiQuotaService.refundText({ userId, config });
    console.error('Explain topic error:', error);
    rememberTurn(userStates, chatId, { ...state.payload, explainHistory: history, topic, subject, grade });
    await bot.sendMessage(
      chatId,
      'Не вдалося отримати пояснення. Спробуй ще раз пізніше.',
      keyboard
    );
    return { ok: false, reward: false, calledAi: false };
  }
}

module.exports = {
  handleExplainTopic,
  trimExplainHistory,
  isExplainState,
  readExplainState,
  explainReplyKeyboard,
  buildFollowUpMessages,
  NEW_TOPIC_BUTTON,
  HISTORY_LIMIT,
};
