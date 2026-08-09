const fs = require('fs');
const path = require('path');

const ASSETS_FILE = path.join(__dirname, '..', 'data', 'animation_assets.json');
const ASSETS_DIR = path.join(__dirname, '..', 'assets', 'animations');

function loadAssetStore() {
  try {
    const raw = fs.readFileSync(ASSETS_FILE, 'utf8');
    return JSON.parse(raw || '{}');
  } catch {
    return {};
  }
}

function saveAssetStore(store) {
  fs.writeFileSync(ASSETS_FILE, JSON.stringify(store, null, 2), 'utf8');
}

function mergeAssetDefinition(key, config) {
  const fromFile = loadAssetStore()[key] || {};
  const fromConfig = config?.animations?.assets?.[key] || {};
  return {
    type: fromConfig.type || fromFile.type || 'animation',
    fileId: fromConfig.fileId || fromFile.fileId || null,
    sourceUrl: fromConfig.sourceUrl || fromFile.sourceUrl || null,
    localFile: fromConfig.localFile || fromFile.localFile || null,
    stickerFileId: fromConfig.stickerFileId || fromFile.stickerFileId || null,
  };
}

function rememberAssetFileId(key, fileId, field = 'fileId') {
  if (!key || !fileId) {
    return;
  }
  const store = loadAssetStore();
  store[key] = store[key] || {};
  store[key][field] = fileId;
  saveAssetStore(store);
}

function resolveLocalPath(relativePath) {
  if (!relativePath) {
    return null;
  }
  const full = path.isAbsolute(relativePath)
    ? relativePath
    : path.join(ASSETS_DIR, relativePath);
  return fs.existsSync(full) ? full : null;
}

async function sendAnimationAsset(bot, chatId, asset, options = {}) {
  const caption = options.caption;
  const replyMarkup = options.reply_markup;

  if (asset.fileId) {
    return bot.sendAnimation(chatId, asset.fileId, {
      caption,
      parse_mode: options.parse_mode,
      reply_markup: replyMarkup,
    });
  }

  const localPath = resolveLocalPath(asset.localFile);
  if (localPath) {
    const sent = await bot.sendAnimation(chatId, fs.createReadStream(localPath), {
      caption,
      parse_mode: options.parse_mode,
      reply_markup: replyMarkup,
    });
    if (sent?.animation?.file_id) {
      return sent;
    }
    return sent;
  }

  if (asset.sourceUrl) {
    return bot.sendAnimation(chatId, asset.sourceUrl, {
      caption,
      parse_mode: options.parse_mode,
      reply_markup: replyMarkup,
    });
  }

  return null;
}

async function sendStickerAsset(bot, chatId, asset) {
  if (asset.stickerFileId) {
    return bot.sendSticker(chatId, asset.stickerFileId);
  }
  if (asset.fileId) {
    return bot.sendSticker(chatId, asset.fileId);
  }
  return null;
}

/**
 * Надсилає системну анімацію за ключем (privateChatSearch, levelUp, …).
 * Після першого upload зберігає file_id у animation_assets.json.
 */
async function sendSystemAnimation(bot, chatId, assetKey, config, options = {}) {
  const asset = mergeAssetDefinition(assetKey, config);

  if (asset.type === 'sticker') {
    await bot.sendChatAction(chatId, 'choose_sticker').catch(() => {});
    const sent = await sendStickerAsset(bot, chatId, asset);
    if (sent?.sticker?.file_id) {
      rememberAssetFileId(assetKey, sent.sticker.file_id, 'stickerFileId');
    }
    return sent;
  }

  await bot.sendChatAction(chatId, 'upload_video').catch(() => {});

  const sent = await sendAnimationAsset(bot, chatId, asset, options);
  if (sent?.animation?.file_id) {
    rememberAssetFileId(assetKey, sent.animation.file_id, 'fileId');
  }
  return sent;
}

async function warmUpAnimationCache(bot, config) {
  const warmupChatId = process.env.ANIMATION_WARMUP_CHAT_ID || config.animations?.warmupChatId;
  if (!warmupChatId) {
    return;
  }

  const keys = Object.keys(loadAssetStore());
  for (const key of keys) {
    const asset = mergeAssetDefinition(key, config);
    if (asset.fileId || asset.stickerFileId) {
      continue;
    }
    try {
      await sendSystemAnimation(bot, Number(warmupChatId), key, config, { caption: `[warmup:${key}]` });
    } catch (err) {
      console.warn(`Animation warmup failed for ${key}:`, err.message || err);
    }
  }
}

module.exports = {
  sendSystemAnimation,
  warmUpAnimationCache,
  mergeAssetDefinition,
  rememberAssetFileId,
  loadAssetStore,
};
