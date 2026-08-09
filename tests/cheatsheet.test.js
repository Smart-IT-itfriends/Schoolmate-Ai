const test = require('node:test');
const assert = require('node:assert/strict');
const { compactCheatsheetText, getCheatsheetLimits } = require('../handlers/cheatsheet');

const config = {
  cheatsheet: { maxChars: 100, maxLines: 5, maxBulletPoints: 8 },
};

test('compactCheatsheetText limits lines and characters', () => {
  const long = Array.from({ length: 20 }, (_, i) => `• пункт ${i + 1}`).join('\n');
  const out = compactCheatsheetText(long, config);
  assert.ok(out.split('\n').length <= 5);
  assert.ok(out.length <= 101);
});

test('getCheatsheetLimits uses defaults', () => {
  const limits = getCheatsheetLimits({});
  assert.equal(limits.maxChars, 650);
  assert.equal(limits.maxLines, 14);
});
