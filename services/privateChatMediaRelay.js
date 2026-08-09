const { SlidingWindowRateLimiter } = require('./globalChatRateLimiter');

const limitersByWindow = new Map();

function getRateLimitMs(config) {
  return Number(config.privateChat?.animationRateLimitMs || config.animations?.mediaRateLimitMs || 3000);
}

function getMaxUserAnimationBytes(config) {
  return Number(
    config.privateChat?.maxAnimationBytes ||
      config.animations?.maxUserAnimationBytes ||
      3 * 1024 * 1024
  );
}

function getIncomingMediaByteSize(msg) {
  if (msg.animation?.file_size) {
    return msg.animation.file_size;
  }
  if (msg.video?.file_size) {
    return msg.video.file_size;
  }
  if (msg.video_note?.file_size) {
    return msg.video_note.file_size;
  }
  if (msg.document?.file_size) {
    return msg.document.file_size;
  }
  if (msg.sticker?.file_size) {
    return msg.sticker.file_size;
  }
  return 0;
}

function isHeavyAnimatedMessage(msg) {
  return Boolean(msg.animation || msg.sticker || msg.video_note);
}

function getMediaLimiter(config) {
  const windowMs = getRateLimitMs(config);
  if (!limitersByWindow.has(windowMs)) {
    limitersByWindow.set(windowMs, new SlidingWindowRateLimiter(windowMs, 1));
  }
  return limitersByWindow.get(windowMs);
}

function checkMediaRateLimit(userId, config) {
  const windowMs = getRateLimitMs(config);
  if (windowMs <= 0) {
    return { allowed: true };
  }
  const result = getMediaLimiter(config).hit(String(userId));
  if (!result.allowed) {
    return {
      allowed: false,
      retryAfterSec: Math.ceil((result.retryAfterMs || windowMs) / 1000),
    };
  }
  return { allowed: true };
}

function checkMediaSize(msg, config) {
  const maxBytes = getMaxUserAnimationBytes(config);
  const size = getIncomingMediaByteSize(msg);
  if (!size || size <= maxBytes) {
    return { ok: true };
  }
  return { ok: false, size, maxBytes };
}

async function sendPartnerChatAction(bot, partnerChatId, msg) {
  if (msg.animation || msg.video) {
    await bot.sendChatAction(partnerChatId, 'upload_video').catch(() => {});
    return;
  }
  if (msg.sticker) {
    await bot.sendChatAction(partnerChatId, 'choose_sticker').catch(() => {});
    return;
  }
  if (msg.video_note) {
    await bot.sendChatAction(partnerChatId, 'upload_video_note').catch(() => {});
    return;
  }
  if (msg.voice || msg.audio) {
    await bot.sendChatAction(partnerChatId, 'upload_voice').catch(() => {});
    return;
  }
  if (msg.photo) {
    await bot.sendChatAction(partnerChatId, 'upload_photo').catch(() => {});
  }
}

async function relayByMessageType(bot, partnerChatId, msg) {
  const caption = msg.caption || undefined;

  if (msg.animation) {
    return bot.sendAnimation(partnerChatId, msg.animation.file_id, { caption });
  }
  if (msg.sticker) {
    return bot.sendSticker(partnerChatId, msg.sticker.file_id);
  }
  if (msg.video_note) {
    return bot.sendVideoNote(partnerChatId, msg.video_note.file_id);
  }
  if (msg.video) {
    return bot.sendVideo(partnerChatId, msg.video.file_id, { caption });
  }
  if (msg.photo?.length) {
    const best = msg.photo[msg.photo.length - 1];
    return bot.sendPhoto(partnerChatId, best.file_id, { caption });
  }
  if (msg.voice) {
    return bot.sendVoice(partnerChatId, msg.voice.file_id, { caption });
  }
  if (msg.audio) {
    return bot.sendAudio(partnerChatId, msg.audio.file_id, { caption });
  }
  if (msg.document) {
    return bot.sendDocument(partnerChatId, msg.document.file_id, { caption });
  }

  return bot.copyMessage(partnerChatId, msg.chat.id, msg.message_id);
}

module.exports = {
  getIncomingMediaByteSize,
  isHeavyAnimatedMessage,
  checkMediaRateLimit,
  checkMediaSize,
  sendPartnerChatAction,
  relayByMessageType,
};
