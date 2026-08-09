const test = require('node:test');
const assert = require('node:assert/strict');
const {
  checkMediaSize,
  checkMediaRateLimit,
  getIncomingMediaByteSize,
  isHeavyAnimatedMessage,
} = require('../services/privateChatMediaRelay');

const config = {
  privateChat: { maxAnimationBytes: 1000, animationRateLimitMs: 3000 },
};

test('getIncomingMediaByteSize reads animation file_size', () => {
  assert.equal(getIncomingMediaByteSize({ animation: { file_size: 500 } }), 500);
});

test('checkMediaSize rejects oversized animation', () => {
  const result = checkMediaSize({ animation: { file_size: 5000 } }, config);
  assert.equal(result.ok, false);
});

test('isHeavyAnimatedMessage detects sticker and video_note', () => {
  assert.equal(isHeavyAnimatedMessage({ sticker: {} }), true);
  assert.equal(isHeavyAnimatedMessage({ text: 'hi' }), false);
});

test('checkMediaRateLimit enforces cooldown', () => {
  const userId = `rate-test-${Date.now()}`;
  assert.equal(checkMediaRateLimit(userId, config).allowed, true);
  const second = checkMediaRateLimit(userId, config);
  assert.equal(second.allowed, false);
  assert.ok(second.retryAfterSec >= 1);
});
