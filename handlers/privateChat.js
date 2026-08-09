const privateChatStore = require('../services/privateChatStore');
const adminService = require('../services/adminService');
const userService = require('../services/userService');
const botAnimationService = require('../services/botAnimationService');
const {
  checkMediaRateLimit,
  checkMediaSize,
  isHeavyAnimatedMessage,
  sendPartnerChatAction,
  relayByMessageType,
} = require('../services/privateChatMediaRelay');
const { mainKeyboard } = require('../keyboards');

const END_CHAT_TEXT = '🛑 Завершити чат';
const NEXT_PARTNER_TEXT = '⏭️ Наступний співрозмовник';
const REPORT_TEXT = '⚠️ Поскаржитися';
const CANCEL_SEARCH_TEXT = '❌ Скасувати пошук';

const privateChatKeyboard = {
  reply_markup: {
    keyboard: [[END_CHAT_TEXT, NEXT_PARTNER_TEXT], [REPORT_TEXT]],
    resize_keyboard: true,
  },
};

const searchKeyboard = {
  reply_markup: {
    keyboard: [[CANCEL_SEARCH_TEXT]],
    resize_keyboard: true,
  },
};

const matchmakingTimers = new Map();
const searchAnimationMessageIds = new Map();

function escapeHtml(text) {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function buildChatMenuKeyboard() {
  return {
    reply_markup: {
      inline_keyboard: [
        [{ text: '🎲 Випадковий співрозмовник', callback_data: 'private_chat:random' }],
        [{ text: '🆔 Написати за ID', callback_data: 'private_chat:by_id' }],
      ],
    },
  };
}

function clearMatchmakingTimer(userId) {
  const key = String(userId);
  const timer = matchmakingTimers.get(key);
  if (timer) {
    clearTimeout(timer);
    matchmakingTimers.delete(key);
  }
}

function getMediaPrefs(session, config) {
  const defaults = config.privateChat?.mediaDefaults || {};
  const prefs = session?.privateChatMedia || {};
  return {
    allowStickers: prefs.allowStickers !== false && defaults.allowStickers !== false,
    allowVoice: prefs.allowVoice !== false && defaults.allowVoice !== false,
    allowAnimations: prefs.allowAnimations !== false && defaults.allowAnimations !== false,
  };
}

async function clearSearchAnimation(bot, userId, chatId) {
  const key = String(userId);
  const messageId = searchAnimationMessageIds.get(key);
  searchAnimationMessageIds.delete(key);
  if (messageId && chatId) {
    try {
      await bot.deleteMessage(chatId, messageId);
    } catch {
      // ignore
    }
  }
}

async function sendSearchAnimation(bot, chatId, userId, config) {
  await clearSearchAnimation(bot, userId, chatId);
  try {
    await bot.sendChatAction(chatId, 'typing').catch(() => {});
    const sent = await botAnimationService.sendSystemAnimation(bot, chatId, 'privateChatSearch', config, {
      caption: config.messages.privateChatSearchingAnimationCaption,
    });
    if (sent?.message_id) {
      searchAnimationMessageIds.set(String(userId), sent.message_id);
    }
  } catch (err) {
    console.warn('Private chat search animation failed:', err.message || err);
  }
}

async function sendMatchAnimation(bot, chatId, config) {
  try {
    await botAnimationService.sendSystemAnimation(bot, chatId, 'privateChatMatched', config, {
      caption: config.messages.privateChatMatchedAnimationCaption,
    });
  } catch (err) {
    console.warn('Private chat match animation failed:', err.message || err);
  }
}

function isPrivateChatState(state) {
  return (
    state === 'private_chat' ||
    state === 'private_chat_searching' ||
    state === 'private_chat_await_id'
  );
}

function isPrivateChatMenuText(text) {
  return text === '💬 Приватний чат';
}

async function notifyAdmins(bot, config, html) {
  const users = userService.loadUsers();
  const admins = new Set(
    (config.admin?.allowedIds || []).map((id) => String(id))
  );
  for (const [userId, session] of Object.entries(users)) {
    if (session?.username && adminService.isAdminUser({ id: Number(userId), username: session.username })) {
      admins.add(String(userId));
    }
  }
  for (const adminId of admins) {
    try {
      await bot.sendMessage(Number(adminId), html, { parse_mode: 'HTML' });
    } catch {
      // ignore delivery failures
    }
  }
}

async function activateChat(bot, chat, userStates, config, initiatorUserId) {
  userStates[chat.userAChatId] = 'private_chat';
  userStates[chat.userBChatId] = 'private_chat';

  await clearSearchAnimation(bot, chat.userAId, chat.userAChatId);
  await clearSearchAnimation(bot, chat.userBId, chat.userBChatId);

  await sendMatchAnimation(bot, chat.userAChatId, config);
  await sendMatchAnimation(bot, chat.userBChatId, config);

  const msgA =
    String(chat.userAId) === String(initiatorUserId)
      ? config.messages.privateChatMatchedInitiator
      : config.messages.privateChatMatchedPartner;
  const msgB =
    String(chat.userBId) === String(initiatorUserId)
      ? config.messages.privateChatMatchedInitiator
      : config.messages.privateChatMatchedPartner;

  await bot.sendMessage(chat.userAChatId, msgA, {
    parse_mode: 'HTML',
    ...privateChatKeyboard,
  });
  await bot.sendMessage(chat.userBChatId, msgB, {
    parse_mode: 'HTML',
    ...privateChatKeyboard,
  });
}

async function tryPairFromPool(bot, chatId, userId, session, userStates, config) {
  const opponent = privateChatStore.findOpponentInPool(userId);
  if (!opponent) {
    return false;
  }

  if (privateChatStore.findActiveChatForUser(opponent.userId)) {
    privateChatStore.removeFromPool(opponent.userId);
    return false;
  }

  privateChatStore.removeFromPool(opponent.userId);
  privateChatStore.removeFromPool(userId);
  clearMatchmakingTimer(userId);
  clearMatchmakingTimer(opponent.userId);

  const chat = privateChatStore.createActiveChat({
    userAId: opponent.userId,
    userBId: userId,
    userAChatId: opponent.chatId,
    userBChatId: chatId,
  });

  delete userStates[opponent.chatId];
  delete userStates[chatId];

  await activateChat(bot, chat, userStates, config, userId);
  return true;
}

async function startChatMenu(bot, chatId, userId, session, userStates, config) {
  if (!session || session.step !== 'completed') {
    await bot.sendMessage(chatId, 'Спочатку заверши реєстрацію через /start');
    return;
  }

  if (privateChatStore.isBlocked(userId)) {
    await bot.sendMessage(chatId, config.messages.privateChatBlocked, { parse_mode: 'HTML' });
    return;
  }

  if (privateChatStore.findActiveChatForUser(userId)) {
    await bot.sendMessage(chatId, config.messages.privateChatAlreadyInChat, {
      parse_mode: 'HTML',
      ...privateChatKeyboard,
    });
    return;
  }

  await bot.sendMessage(chatId, config.messages.privateChatMenu, {
    parse_mode: 'HTML',
    ...buildChatMenuKeyboard(),
  });
}

async function startRandomSearch(bot, chatId, userId, session, userStates, config) {
  if (privateChatStore.isBlocked(userId)) {
    await bot.sendMessage(chatId, config.messages.privateChatBlocked, { parse_mode: 'HTML' });
    return;
  }

  if (privateChatStore.findActiveChatForUser(userId)) {
    await bot.sendMessage(chatId, config.messages.privateChatAlreadyInChat, { parse_mode: 'HTML' });
    return;
  }

  clearMatchmakingTimer(userId);

  const paired = await tryPairFromPool(bot, chatId, userId, session, userStates, config);
  if (paired) {
    return;
  }

  privateChatStore.upsertPoolEntry({
    userId,
    chatId,
    name: session.name || 'Користувач',
  });
  userStates[chatId] = 'private_chat_searching';

  await sendSearchAnimation(bot, chatId, userId, config);

  await bot.sendMessage(chatId, config.messages.privateChatSearching, {
    parse_mode: 'HTML',
    ...searchKeyboard,
  });

  const waitMs = config.privateChat?.matchmakingTimeoutMs || 90000;
  const timer = setTimeout(async () => {
    matchmakingTimers.delete(String(userId));
    if (!privateChatStore.getPoolEntry(userId)) {
      return;
    }
    try {
      await bot.sendMessage(chatId, config.messages.privateChatNoMatch, { parse_mode: 'HTML' });
    } catch (err) {
      console.error('Private chat matchmaking timeout failed:', err.message || err);
    }
  }, waitMs);

  matchmakingTimers.set(String(userId), timer);
}

async function askPartnerId(bot, chatId, userStates, config) {
  userStates[chatId] = 'private_chat_await_id';
  await bot.sendMessage(chatId, config.messages.privateChatAskId, { parse_mode: 'HTML' });
}

async function startChatWithPartner(bot, chatId, userId, session, userStates, config, partnerIdRaw) {
  const partnerId = String(partnerIdRaw || '').trim();

  if (!/^\d{5,15}$/.test(partnerId)) {
    await bot.sendMessage(chatId, config.messages.privateChatInvalidId, { parse_mode: 'HTML' });
    return;
  }

  if (partnerId === String(userId)) {
    await bot.sendMessage(chatId, config.messages.privateChatSelfId, { parse_mode: 'HTML' });
    return;
  }

  if (privateChatStore.isBlocked(userId) || privateChatStore.isBlocked(partnerId)) {
    await bot.sendMessage(chatId, config.messages.privateChatPartnerBlocked, { parse_mode: 'HTML' });
    return;
  }

  const partnerSession = userService.getSession(partnerId);
  if (!partnerSession || partnerSession.step !== 'completed') {
    await bot.sendMessage(chatId, config.messages.privateChatPartnerNotRegistered, { parse_mode: 'HTML' });
    return;
  }

  if (privateChatStore.findActiveChatForUser(userId)) {
    await bot.sendMessage(chatId, config.messages.privateChatAlreadyInChat, { parse_mode: 'HTML' });
    return;
  }

  if (privateChatStore.findActiveChatForUser(partnerId)) {
    await bot.sendMessage(chatId, config.messages.privateChatPartnerBusy, { parse_mode: 'HTML' });
    return;
  }

  privateChatStore.removeFromPool(userId);
  privateChatStore.removeFromPool(partnerId);
  clearMatchmakingTimer(userId);
  clearMatchmakingTimer(partnerId);

  const partnerChatId = Number(partnerId);
  const chat = privateChatStore.createActiveChat({
    userAId: userId,
    userBId: partnerId,
    userAChatId: chatId,
    userBChatId: partnerChatId,
  });

  delete userStates[chatId];
  if (userStates[partnerChatId]) {
    delete userStates[partnerChatId];
  }

  await activateChat(bot, chat, userStates, config, userId);
}

async function cancelSearch(bot, chatId, userId, userStates, config) {
  privateChatStore.removeFromPool(userId);
  clearMatchmakingTimer(userId);
  await clearSearchAnimation(bot, userId, chatId);
  if (userStates[chatId] === 'private_chat_searching') {
    delete userStates[chatId];
  }
  await bot.sendMessage(chatId, config.messages.privateChatSearchCancelled, {
    parse_mode: 'HTML',
    ...mainKeyboard,
  });
}

function getMessagePreview(msg) {
  if (msg.text) {
    return msg.text;
  }
  if (msg.caption) {
    return msg.caption;
  }
  if (msg.sticker) {
    return '[sticker]';
  }
  if (msg.voice) {
    return '[voice]';
  }
  if (msg.video_note) {
    return '[video_note]';
  }
  if (msg.photo) {
    return '[photo]';
  }
  if (msg.video) {
    return '[video]';
  }
  if (msg.audio) {
    return '[audio]';
  }
  if (msg.document) {
    return `[document:${msg.document.file_name || 'file'}]`;
  }
  if (msg.animation) {
    return '[animation]';
  }
  return '[message]';
}

function getMessageType(msg) {
  if (msg.text) return 'text';
  if (msg.sticker) return 'sticker';
  if (msg.voice) return 'voice';
  if (msg.video_note) return 'video_note';
  if (msg.photo) return 'photo';
  if (msg.video) return 'video';
  if (msg.audio) return 'audio';
  if (msg.document) return 'document';
  if (msg.animation) return 'animation';
  return 'other';
}

function isAllowedMedia(msg, session, config) {
  const prefs = getMediaPrefs(session, config);
  const type = getMessageType(msg);
  if (type === 'sticker' && !prefs.allowStickers) {
    return { ok: false, reason: config.messages.privateChatStickersDisabled };
  }
  if (type === 'animation' && !prefs.allowAnimations) {
    return { ok: false, reason: config.messages.privateChatAnimationsDisabled };
  }
  if ((type === 'voice' || type === 'video_note') && !prefs.allowVoice) {
    return { ok: false, reason: config.messages.privateChatVoiceDisabled };
  }
  return { ok: true };
}

async function relayToPartner(bot, msg, session, config, userStates) {
  const userId = msg.from.id;
  const chatId = msg.chat.id;
  const activeChat = privateChatStore.findActiveChatForUser(userId);
  if (!activeChat) {
    return { handled: false };
  }

  const partner = privateChatStore.getPartnerInChat(activeChat, userId);
  if (!partner) {
    return { handled: true, ok: false };
  }

  const mediaCheck = isAllowedMedia(msg, session, config);
  if (!mediaCheck.ok) {
    await bot.sendMessage(chatId, mediaCheck.reason, { parse_mode: 'HTML', ...privateChatKeyboard });
    return { handled: true, ok: true };
  }

  if (isHeavyAnimatedMessage(msg)) {
    const sizeCheck = checkMediaSize(msg, config);
    if (!sizeCheck.ok) {
      const maxMb = (sizeCheck.maxBytes / (1024 * 1024)).toFixed(1);
      await bot.sendMessage(
        chatId,
        config.messages.privateChatAnimationTooLarge.replace('{maxMb}', maxMb),
        { parse_mode: 'HTML', ...privateChatKeyboard }
      );
      return { handled: true, ok: true };
    }

    const rate = checkMediaRateLimit(userId, config);
    if (!rate.allowed) {
      await bot.sendMessage(
        chatId,
        config.messages.privateChatMediaRateLimit.replace('{seconds}', String(rate.retryAfterSec || 3)),
        { parse_mode: 'HTML', ...privateChatKeyboard }
      );
      return { handled: true, ok: true };
    }
  }

  try {
    await sendPartnerChatAction(bot, partner.chatId, msg);
    await relayByMessageType(bot, partner.chatId, msg);
    privateChatStore.appendMessageLog(activeChat.id, {
      fromUserId: userId,
      messageType: getMessageType(msg),
      preview: getMessagePreview(msg),
    });
    return { handled: true, ok: true };
  } catch (err) {
    try {
      await bot.copyMessage(partner.chatId, chatId, msg.message_id);
      privateChatStore.appendMessageLog(activeChat.id, {
        fromUserId: userId,
        messageType: getMessageType(msg),
        preview: getMessagePreview(msg),
      });
      return { handled: true, ok: true };
    } catch (errCopy) {
      try {
        await bot.forwardMessage(partner.chatId, chatId, msg.message_id);
        privateChatStore.appendMessageLog(activeChat.id, {
          fromUserId: userId,
          messageType: getMessageType(msg),
          preview: getMessagePreview(msg),
        });
        return { handled: true, ok: true };
      } catch (err2) {
        console.error('Private chat relay failed:', err2.message || err2);
        if (err2.response?.body?.error_code === 403) {
          privateChatStore.endChat(activeChat.id, 'partner_blocked_bot');
          if (userStates) {
            delete userStates[chatId];
          }
          await bot.sendMessage(chatId, config.messages.privateChatPartnerLeft, {
            parse_mode: 'HTML',
            ...mainKeyboard,
          });
          return { handled: true, ok: false };
        }
        await bot.sendMessage(chatId, config.messages.privateChatRelayFailed, {
          parse_mode: 'HTML',
          ...privateChatKeyboard,
        });
        return { handled: true, ok: false };
      }
    }
  }
}

async function endPrivateChat(bot, chatId, userId, userStates, config, reason) {
  const activeChat = privateChatStore.findActiveChatForUser(userId);
  if (!activeChat) {
    if (userStates[chatId] === 'private_chat_searching') {
      await cancelSearch(bot, chatId, userId, userStates, config);
      return true;
    }
    delete userStates[chatId];
    await bot.sendMessage(chatId, config.messages.privateChatNotInChat, { parse_mode: 'HTML', ...mainKeyboard });
    return true;
  }

  const partner = privateChatStore.getPartnerInChat(activeChat, userId);
  privateChatStore.endChat(activeChat.id, reason || 'user');

  delete userStates[chatId];
  if (partner) {
    delete userStates[partner.chatId];
  }

  await bot.sendMessage(chatId, config.messages.privateChatEndedSelf, {
    parse_mode: 'HTML',
    ...mainKeyboard,
  });

  if (partner) {
    const partnerMsg =
      reason === 'partner_left'
        ? config.messages.privateChatPartnerLeft
        : config.messages.privateChatEndedPartner;
    try {
      await bot.sendMessage(partner.chatId, partnerMsg, { parse_mode: 'HTML', ...mainKeyboard });
    } catch (err) {
      if (err.response?.body?.error_code === 403) {
        // partner already blocked bot
      }
    }
  }

  return true;
}

async function reportPartner(bot, chatId, userId, userStates, config) {
  const activeChat = privateChatStore.findActiveChatForUser(userId);
  if (!activeChat) {
    await bot.sendMessage(chatId, config.messages.privateChatNotInChat, { parse_mode: 'HTML' });
    return true;
  }

  const partner = privateChatStore.getPartnerInChat(activeChat, userId);
  if (!partner) {
    return true;
  }

  const chatRecord = privateChatStore.loadStore().activeChats.find((c) => c.id === activeChat.id);
  const report = privateChatStore.addReport({
    chatId: activeChat.id,
    reporterId: userId,
    reportedUserId: partner.userId,
    reason: 'user_report',
    messageLog: chatRecord?.messageLog || [],
  });

  await bot.sendMessage(chatId, config.messages.privateChatReportSent, {
    parse_mode: 'HTML',
    ...privateChatKeyboard,
  });

  await notifyAdmins(
    bot,
    config,
    `🚩 <b>Скарга в приватному чаті</b>\nID: <code>${report.id}</code>\nЧат: <code>${activeChat.id}</code>\nВід: <code>${userId}</code>\nНа: <code>${partner.userId}</code>\n\nПереглянути: /private_chat_report ${report.id}`
  );

  return true;
}

async function handlePrivateChatText(bot, chatId, userId, text, session, userStates, config) {
  const state = userStates[chatId];

  if (state === 'private_chat_await_id') {
    delete userStates[chatId];
    await startChatWithPartner(bot, chatId, userId, session, userStates, config, text);
    return true;
  }

  if (state === 'private_chat_searching') {
    if (text === CANCEL_SEARCH_TEXT || text === '/stop' || text === '/endchat') {
      await cancelSearch(bot, chatId, userId, userStates, config);
      return true;
    }
    await bot.sendMessage(chatId, config.messages.privateChatSearchingHint, {
      parse_mode: 'HTML',
      ...searchKeyboard,
    });
    return true;
  }

  if (state !== 'private_chat' && !privateChatStore.findActiveChatForUser(userId)) {
    return false;
  }

  if (text === END_CHAT_TEXT || text === '/stop' || text === '/endchat') {
    await endPrivateChat(bot, chatId, userId, userStates, config, 'user');
    return true;
  }

  if (text === NEXT_PARTNER_TEXT) {
    await endPrivateChat(bot, chatId, userId, userStates, config, 'next');
    await startRandomSearch(bot, chatId, userId, session, userStates, config);
    return true;
  }

  if (text === REPORT_TEXT || text.startsWith('/report')) {
    await reportPartner(bot, chatId, userId, userStates, config);
    return true;
  }

  if (text.startsWith('/')) {
    return true;
  }

  return false;
}

async function handleInChatText(bot, msg, session, userStates, config) {
  const chatId = msg.chat.id;
  const userId = msg.from.id;
  const text = msg.text.trim();

  const handled = await handlePrivateChatText(bot, chatId, userId, text, session, userStates, config);
  if (handled) {
    return true;
  }

  if (userStates[chatId] !== 'private_chat' && !privateChatStore.findActiveChatForUser(userId)) {
    return false;
  }

  return relayTextMessage(bot, msg, session, config);
}

async function relayTextMessage(bot, msg, session, config) {
  const userId = msg.from.id;
  const chatId = msg.chat.id;
  const activeChat = privateChatStore.findActiveChatForUser(userId);
  if (!activeChat) {
    return false;
  }

  const partner = privateChatStore.getPartnerInChat(activeChat, userId);
  if (!partner) {
    return true;
  }

  const mediaCheck = isAllowedMedia(msg, session, config);
  if (!mediaCheck.ok) {
    await bot.sendMessage(chatId, mediaCheck.reason, { parse_mode: 'HTML', ...privateChatKeyboard });
    return true;
  }

  try {
    await bot.copyMessage(partner.chatId, chatId, msg.message_id);
  } catch {
    await bot.sendMessage(partner.chatId, msg.text);
  }

  privateChatStore.appendMessageLog(activeChat.id, {
    fromUserId: userId,
    messageType: 'text',
    preview: msg.text,
  });

  return true;
}

async function handlePrivateChatCallback(bot, query, session, userStates, config) {
  const data = String(query.data || '');
  if (!data.startsWith('private_chat:')) {
    return false;
  }

  const chatId = query.message?.chat?.id || query.from.id;
  const userId = query.from.id;
  const action = data.split(':')[1];

  await bot.answerCallbackQuery(query.id);

  if (action === 'random') {
    await startRandomSearch(bot, chatId, userId, session, userStates, config);
    return true;
  }

  if (action === 'by_id') {
    await askPartnerId(bot, chatId, userStates, config);
    return true;
  }

  return true;
}

function clearPrivateChatState(chatId, userId, userStates, bot, config) {
  const state = userStates[chatId];
  if (!isPrivateChatState(state) && !privateChatStore.findActiveChatForUser(userId)) {
    return;
  }

  if (state === 'private_chat_searching') {
    privateChatStore.removeFromPool(userId);
    clearMatchmakingTimer(userId);
  }

  const active = privateChatStore.findActiveChatForUser(userId);
  if (active) {
    const partner = privateChatStore.getPartnerInChat(active, userId);
    privateChatStore.endChat(active.id, 'menu_exit');
    if (partner) {
      delete userStates[partner.chatId];
      if (bot && config) {
        bot.sendMessage(partner.chatId, config.messages.privateChatEndedPartner, {
          parse_mode: 'HTML',
          ...mainKeyboard,
        }).catch(() => {});
      }
    }
  }

  delete userStates[chatId];
}

async function handlePartnerDisconnect(bot, userId, config) {
  const activeChat = privateChatStore.findActiveChatForUser(userId);
  if (!activeChat) {
    return;
  }

  const partner = privateChatStore.getPartnerInChat(activeChat, userId);
  privateChatStore.endChat(activeChat.id, 'partner_blocked_bot');

  if (partner) {
    try {
      await bot.sendMessage(partner.chatId, config.messages.privateChatPartnerLeft, {
        parse_mode: 'HTML',
        ...mainKeyboard,
      });
    } catch {
      // ignore
    }
  }
}

async function handlePrivateChatBanCommand(bot, msg, config) {
  const chatId = msg.chat.id;
  const user = msg.from;
  if (!adminService.isAdminUser(user)) {
    await bot.sendMessage(chatId, config.messages.adminAccessDenied);
    return;
  }

  const parts = String(msg.text || '').trim().split(/\s+/);
  const targetId = parts[1];
  if (!targetId) {
    await bot.sendMessage(chatId, 'Використання: /private_chat_ban <user_id>');
    return;
  }

  const target = adminService.getUserByIdentifier(targetId);
  if (!target) {
    await bot.sendMessage(chatId, config.messages.adminUserNotFound);
    return;
  }

  privateChatStore.blockUser(target.id);
  privateChatStore.endChatForUser(target.id, 'admin_ban');
  adminService.logAction(user, 'private_chat_ban', target.id, '');
  await bot.sendMessage(chatId, `✅ Користувача ${target.id} заблоковано в приватному чаті.`, { parse_mode: 'HTML' });
}

async function handlePrivateChatUnbanCommand(bot, msg, config) {
  const chatId = msg.chat.id;
  const user = msg.from;
  if (!adminService.isAdminUser(user)) {
    await bot.sendMessage(chatId, config.messages.adminAccessDenied);
    return;
  }

  const parts = String(msg.text || '').trim().split(/\s+/);
  const targetId = parts[1];
  if (!targetId) {
    await bot.sendMessage(chatId, 'Використання: /private_chat_unban <user_id>');
    return;
  }

  privateChatStore.unblockUser(targetId);
  adminService.logAction(user, 'private_chat_unban', targetId, '');
  await bot.sendMessage(chatId, `✅ Користувача ${targetId} розблоковано в приватному чаті.`, { parse_mode: 'HTML' });
}

async function handlePrivateChatSessionsCommand(bot, msg, config) {
  const chatId = msg.chat.id;
  const user = msg.from;
  if (!adminService.isAdminUser(user)) {
    await bot.sendMessage(chatId, config.messages.adminAccessDenied);
    return;
  }

  const sessions = privateChatStore.getActiveSessionsSummary();
  if (!sessions.length) {
    await bot.sendMessage(chatId, 'ℹ️ Активних приватних сесій зараз немає.');
    return;
  }

  const lines = sessions.map(
    (s) =>
      `<code>${s.id}</code> · ${s.userAId} ↔ ${s.userBId} · ${escapeHtml(s.createdAt)}`
  );
  await bot.sendMessage(chatId, `💬 <b>Активні приватні сесії (${sessions.length})</b>\n\n${lines.join('\n')}`, {
    parse_mode: 'HTML',
  });
}

async function handlePrivateChatReportCommand(bot, msg, config) {
  const chatId = msg.chat.id;
  const user = msg.from;
  if (!adminService.isAdminUser(user)) {
    await bot.sendMessage(chatId, config.messages.adminAccessDenied);
    return;
  }

  const parts = String(msg.text || '').trim().split(/\s+/);
  const reportId = parts[1];
  if (!reportId) {
    const recent = privateChatStore.getRecentReports(10);
    if (!recent.length) {
      await bot.sendMessage(chatId, 'Скарг поки немає.');
      return;
    }
    const lines = recent.map(
      (r) => `<code>${r.id}</code> · чат ${r.chatId} · ${r.reporterId} → ${r.reportedUserId}`
    );
    await bot.sendMessage(chatId, `🚩 Останні скарги:\n${lines.join('\n')}\n\nДеталі: /private_chat_report <id>`, {
      parse_mode: 'HTML',
    });
    return;
  }

  const store = privateChatStore.loadStore();
  const report = store.reports.find((r) => r.id === reportId);
  if (!report) {
    await bot.sendMessage(chatId, '❌ Скаргу не знайдено.');
    return;
  }

  const logLines = (report.messageLog || [])
    .slice(-15)
    .map((entry) => `${entry.at} · ${entry.fromUserId} · ${entry.messageType}: ${escapeHtml(entry.preview)}`);

  await bot.sendMessage(
    chatId,
    [
      `🚩 <b>Скарга</b> <code>${report.id}</code>`,
      `Чат: <code>${report.chatId}</code>`,
      `Від: <code>${report.reporterId}</code> → <code>${report.reportedUserId}</code>`,
      `Причина: ${escapeHtml(report.reason)}`,
      '',
      '<b>Останні повідомлення (лог):</b>',
      logLines.length ? logLines.join('\n') : '—',
    ].join('\n'),
    { parse_mode: 'HTML' }
  );
}

module.exports = {
  privateChatKeyboard,
  isPrivateChatMenuText,
  isPrivateChatState,
  startChatMenu,
  startRandomSearch,
  handlePrivateChatText,
  handleInChatText,
  relayTextMessage,
  relayToPartner,
  handlePrivateChatCallback,
  clearPrivateChatState,
  handlePartnerDisconnect,
  handlePrivateChatBanCommand,
  handlePrivateChatUnbanCommand,
  handlePrivateChatSessionsCommand,
  handlePrivateChatReportCommand,
  endPrivateChat,
};
