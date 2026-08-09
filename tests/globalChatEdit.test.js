const test = require('node:test');
const assert = require('node:assert/strict');
const globalChatService = require('../services/globalChatService');

test('getMessageTextForViewer returns current text for everyone', () => {
  const message = {
    userId: '1',
    text: 'оновлений текст',
    editedAt: '2026-01-01T00:00:00.000Z',
  };
  assert.equal(globalChatService.getMessageTextForViewer(message), 'оновлений текст');
  assert.equal(globalChatService.getMessageTextForViewer(message, '2'), 'оновлений текст');
});
