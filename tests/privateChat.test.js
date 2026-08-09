const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const STORE_FILE = path.join(__dirname, '..', 'data', 'private_chats.json');
const BACKUP_FILE = path.join(__dirname, '..', 'data', 'private_chats.test-backup.json');

test('privateChatStore manages pool and active chat lifecycle', () => {
  if (fs.existsSync(STORE_FILE)) {
    fs.copyFileSync(STORE_FILE, BACKUP_FILE);
  }

  fs.writeFileSync(
    STORE_FILE,
    JSON.stringify({ matchmakingPool: [], activeChats: [], reports: [], blockedUserIds: [] }, null, 2),
    'utf8'
  );

  const store = require('../services/privateChatStore');

  store.upsertPoolEntry({ userId: '1', chatId: 1, name: 'A' });
  store.upsertPoolEntry({ userId: '2', chatId: 2, name: 'B' });
  assert.ok(store.findOpponentInPool('1'));

  const chat = store.createActiveChat({
    userAId: '1',
    userBId: '2',
    userAChatId: 1,
    userBChatId: 2,
  });
  assert.equal(chat.status, 'active');
  assert.ok(store.findActiveChatForUser('2'));

  const partner = store.getPartnerInChat(chat, '1');
  assert.equal(partner.userId, '2');

  store.endChat(chat.id, 'test');
  assert.equal(store.findActiveChatForUser('1'), null);

  if (fs.existsSync(BACKUP_FILE)) {
    fs.copyFileSync(BACKUP_FILE, STORE_FILE);
    fs.unlinkSync(BACKUP_FILE);
  }
});
