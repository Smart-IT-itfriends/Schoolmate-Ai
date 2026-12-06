const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'schoolmate-data-'));
process.env.USERS_FILE = path.join(dir, 'users.json');
process.env.DUELS_FILE = path.join(dir, 'duels.json');
process.env.GLOBAL_CHAT_FILE = path.join(dir, 'global_chat.json');
process.env.PRIVATE_CHATS_FILE = path.join(dir, 'private_chats.json');
process.env.SUPPORT_FILE = path.join(dir, 'support.json');
process.env.EXAMS_FILE = path.join(dir, 'exams.json');
process.env.USER_QUESTS_FILE = path.join(dir, 'user_quests.json');
process.env.TRANSACTIONS_FILE = path.join(dir, 'transactions.json');

const userService = require('../services/userService');
const duelStore = require('../services/duelStore');
const globalChatStore = require('../services/globalChatStorePersistence');
const privateChatStore = require('../services/privateChatStore');
const supportService = require('../services/supportService');
const examService = require('../services/examService');
const questService = require('../services/questService');
const economyStore = require('../services/economyStore');

test('example data files are valid empty templates', () => {
  const examples = [
    'users.example.json',
    'global_chat.example.json',
    'private_chats.example.json',
    'duels.example.json',
    'support.example.json',
    'exams.example.json',
    'user_quests.example.json',
    'transactions.example.json',
  ];
  for (const name of examples) {
    const parsed = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', name), 'utf8'));
    assert.ok(parsed !== undefined, name);
  }
});

test('stores start empty when the working JSON files are missing', () => {
  assert.deepEqual(userService.loadUsers(), {});
  assert.deepEqual(duelStore.loadStore().duels, []);
  assert.deepEqual(globalChatStore.loadStore().messages, []);
  assert.deepEqual(privateChatStore.loadStore().activeChats, []);
  assert.equal(supportService.getOpenTicketByUser('1'), null);
  assert.deepEqual(examService.getAllExams(), []);
  assert.deepEqual(questService.ensureUserQuests('1').topic_explorer.currentProgress, 0);
  assert.deepEqual(economyStore.readTransactions(), []);

  assert.doesNotThrow(() => duelStore.saveStore(duelStore.loadStore()));
  assert.doesNotThrow(() => globalChatStore.saveStore(globalChatStore.loadStore()));
  assert.equal(fs.existsSync(process.env.DUELS_FILE), true);
});

test.after(() => {
  fs.rmSync(dir, { recursive: true, force: true });
});
