const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const STORE_FILE = process.env.PRIVATE_CHATS_FILE || path.join(__dirname, '..', 'data', 'private_chats.json');

function emptyStore() {
  return {
    matchmakingPool: [],
    activeChats: [],
    reports: [],
    blockedUserIds: [],
  };
}

function loadStore() {
  try {
    const data = fs.readFileSync(STORE_FILE, 'utf8');
    const parsed = JSON.parse(data || '{}');
    return {
      matchmakingPool: Array.isArray(parsed.matchmakingPool) ? parsed.matchmakingPool : [],
      activeChats: Array.isArray(parsed.activeChats) ? parsed.activeChats : [],
      reports: Array.isArray(parsed.reports) ? parsed.reports : [],
      blockedUserIds: Array.isArray(parsed.blockedUserIds) ? parsed.blockedUserIds : [],
    };
  } catch {
    return emptyStore();
  }
}

function saveStore(store) {
  fs.mkdirSync(path.dirname(STORE_FILE), { recursive: true });
  fs.writeFileSync(STORE_FILE, JSON.stringify(store, null, 2), 'utf8');
}

function createChatId() {
  return `pc_${Date.now().toString(36)}${crypto.randomBytes(2).toString('hex')}`;
}

function createReportId() {
  return `pr_${Date.now().toString(36)}${crypto.randomBytes(2).toString('hex')}`;
}

function normalizeUserId(userId) {
  return String(userId);
}

function isBlocked(userId) {
  const store = loadStore();
  return store.blockedUserIds.map(normalizeUserId).includes(normalizeUserId(userId));
}

function blockUser(userId) {
  const store = loadStore();
  const id = normalizeUserId(userId);
  if (!store.blockedUserIds.map(normalizeUserId).includes(id)) {
    store.blockedUserIds.push(id);
    saveStore(store);
  }
  return true;
}

function unblockUser(userId) {
  const store = loadStore();
  const id = normalizeUserId(userId);
  store.blockedUserIds = store.blockedUserIds.filter((item) => normalizeUserId(item) !== id);
  saveStore(store);
  return true;
}

function findActiveChatForUser(userId) {
  const id = normalizeUserId(userId);
  const store = loadStore();
  return (
    store.activeChats.find(
      (chat) =>
        chat.status === 'active' &&
        (normalizeUserId(chat.userAId) === id || normalizeUserId(chat.userBId) === id)
    ) || null
  );
}

function getPartnerInChat(chat, userId) {
  if (!chat) return null;
  const id = normalizeUserId(userId);
  if (normalizeUserId(chat.userAId) === id) {
    return {
      userId: chat.userBId,
      chatId: chat.userBChatId,
    };
  }
  if (normalizeUserId(chat.userBId) === id) {
    return {
      userId: chat.userAId,
      chatId: chat.userAChatId,
    };
  }
  return null;
}

function upsertPoolEntry(entry) {
  const store = loadStore();
  store.matchmakingPool = store.matchmakingPool.filter(
    (item) => normalizeUserId(item.userId) !== normalizeUserId(entry.userId)
  );
  store.matchmakingPool.push({
    userId: normalizeUserId(entry.userId),
    chatId: entry.chatId,
    name: entry.name || 'Користувач',
    joinedAt: entry.joinedAt || new Date().toISOString(),
  });
  saveStore(store);
}

function removeFromPool(userId) {
  const store = loadStore();
  const before = store.matchmakingPool.length;
  store.matchmakingPool = store.matchmakingPool.filter(
    (item) => normalizeUserId(item.userId) !== normalizeUserId(userId)
  );
  saveStore(store);
  return before !== store.matchmakingPool.length;
}

function getPoolEntry(userId) {
  return loadStore().matchmakingPool.find(
    (item) => normalizeUserId(item.userId) === normalizeUserId(userId)
  ) || null;
}

function findOpponentInPool(userId) {
  const store = loadStore();
  return (
    store.matchmakingPool.find((item) => normalizeUserId(item.userId) !== normalizeUserId(userId)) ||
    null
  );
}

function createActiveChat(payload) {
  const store = loadStore();
  const chat = {
    id: createChatId(),
    userAId: normalizeUserId(payload.userAId),
    userBId: normalizeUserId(payload.userBId),
    userAChatId: payload.userAChatId,
    userBChatId: payload.userBChatId,
    createdAt: new Date().toISOString(),
    endedAt: null,
    status: 'active',
  };
  store.activeChats.push(chat);
  saveStore(store);
  return chat;
}

function endChat(chatId, reason) {
  const store = loadStore();
  const chat = store.activeChats.find((item) => item.id === chatId);
  if (!chat || chat.status !== 'active') {
    return null;
  }
  chat.status = 'ended';
  chat.endedAt = new Date().toISOString();
  chat.endReason = reason || 'user';
  saveStore(store);
  return chat;
}

function endChatForUser(userId, reason) {
  const chat = findActiveChatForUser(userId);
  if (!chat) {
    return null;
  }
  return endChat(chat.id, reason);
}

function addReport(payload) {
  const store = loadStore();
  const report = {
    id: createReportId(),
    chatId: payload.chatId,
    reporterId: normalizeUserId(payload.reporterId),
    reportedUserId: normalizeUserId(payload.reportedUserId),
    reason: payload.reason || 'user_report',
    createdAt: new Date().toISOString(),
    messageLog: Array.isArray(payload.messageLog) ? payload.messageLog : [],
  };
  store.reports.push(report);
  saveStore(store);
  return report;
}

function appendMessageLog(chatId, entry) {
  const store = loadStore();
  const chat = store.activeChats.find((item) => item.id === chatId && item.status === 'active');
  if (!chat) {
    return;
  }
  if (!Array.isArray(chat.messageLog)) {
    chat.messageLog = [];
  }
  chat.messageLog.push({
    fromUserId: normalizeUserId(entry.fromUserId),
    messageType: entry.messageType || 'text',
    preview: String(entry.preview || '').slice(0, 200),
    at: new Date().toISOString(),
  });
  const maxLog = 80;
  if (chat.messageLog.length > maxLog) {
    chat.messageLog = chat.messageLog.slice(-maxLog);
  }
  saveStore(store);
}

function getActiveSessionsSummary() {
  const store = loadStore();
  return store.activeChats
    .filter((chat) => chat.status === 'active')
    .map((chat) => ({
      id: chat.id,
      userAId: chat.userAId,
      userBId: chat.userBId,
      createdAt: chat.createdAt,
    }));
}

function getRecentReports(limit = 20) {
  const store = loadStore();
  return store.reports.slice(-limit).reverse();
}

module.exports = {
  loadStore,
  isBlocked,
  blockUser,
  unblockUser,
  findActiveChatForUser,
  getPartnerInChat,
  upsertPoolEntry,
  removeFromPool,
  getPoolEntry,
  findOpponentInPool,
  createActiveChat,
  endChat,
  endChatForUser,
  addReport,
  appendMessageLog,
  getActiveSessionsSummary,
  getRecentReports,
};
