/**
 * База знань для ШІ-підтримки.
 * Основний текст — docs/ai-support-knowledge.md (редагуй там).
 */
const fs = require('fs');
const path = require('path');

const KNOWLEDGE_MD_PATH = path.join(__dirname, '..', 'docs', 'ai-support-knowledge.md');

function formatDailySpinRewards(config) {
  const rewards = config?.dailySpin?.rewards || [];
  if (!rewards.length) {
    return '• +10 монет, +25 монет, +50 монет, 🧊 заморозка стріку або нічого';
  }
  return rewards.map((item) => `• ${item.label}`).join('\n');
}

function applyKnowledgePlaceholders(template, config) {
  const roulette = config.roulette || {};
  const poker = config.poker || {};
  const globalChat = config.globalChat || {};
  const presets = (roulette.presetBets || [10, 25, 50, 100, 250, 500]).join(', ');

  const replacements = {
    '{{CHEATSHEET_COST}}': String(config.cheatsheet?.cost ?? 500),
    '{{FREEZE_COST}}': String(config.punishment?.freezeItemCost ?? 100),
    '{{DAILY_SPIN_REWARDS}}': formatDailySpinRewards(config),
    '{{DAILY_SPIN_FREEZE_FALLBACK}}': String(
      config.dailySpin?.freezeFallbackCoins ?? config.dailySpin?.freezeFallbackXp ?? 15
    ),
    '{{ROULETTE_WIN_MULT}}': String(roulette.winMultiplier ?? roulette.winProfitPercent ?? 1.5),
    '{{ROULETTE_MIN}}': String(roulette.minBet ?? 5),
    '{{ROULETTE_MAX}}': String(roulette.maxBet ?? 5000),
    '{{ROULETTE_PRESETS}}': presets,
    '{{POKER_WIN_MULT}}': String(poker.winMultiplier ?? 1.5),
    '{{POKER_MIN}}': String(poker.minBet ?? 5),
    '{{POKER_MAX}}': String(poker.maxBet ?? 5000),
    '{{GLOBAL_CHAT_HISTORY}}': String(globalChat.historyLimit ?? 40),
    '{{GLOBAL_CHAT_SLOWMODE}}': String(globalChat.slowModeSeconds ?? 4),
    '{{GLOBAL_CHAT_MAX_LEN}}': String(globalChat.maxMessageLength ?? 250),
    '{{GLOBAL_CHAT_PORT}}': String(globalChat.port ?? 3002),
  };

  let out = template;
  for (const [key, value] of Object.entries(replacements)) {
    out = out.split(key).join(value);
  }
  return out;
}

function loadKnowledgeMarkdown() {
  if (!fs.existsSync(KNOWLEDGE_MD_PATH)) {
    throw new Error(`Missing AI knowledge file: ${KNOWLEDGE_MD_PATH}`);
  }
  return fs.readFileSync(KNOWLEDGE_MD_PATH, 'utf8');
}

function buildBotKnowledge(config) {
  const raw = loadKnowledgeMarkdown();
  return applyKnowledgePlaceholders(raw, config);
}

module.exports = {
  buildBotKnowledge,
  formatDailySpinRewards,
  KNOWLEDGE_MD_PATH,
};
