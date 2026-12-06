const test = require('node:test');
const assert = require('node:assert/strict');

process.env.ADMIN_IDS = '424242, max_misiura, 515151';

const config = require('../config');
const { isAdminUser } = require('../services/adminService');

test('admin rights come only from numeric ADMIN_IDS', () => {
  assert.deepEqual(config.admin.allowedIds, ['424242', '515151']);
  assert.equal(config.admin.usernames, undefined);

  assert.equal(isAdminUser({ id: 1, username: 'max_misiura' }), false);
  assert.equal(isAdminUser({ username: '424242' }), false);
  assert.equal(isAdminUser({ id: 'max_misiura' }), false);
  assert.equal(isAdminUser(null), false);

  assert.equal(isAdminUser({ id: 424242, username: 'stranger' }), true);
  assert.equal(isAdminUser({ id: '515151' }), true);
  assert.equal(isAdminUser({ id: 999999 }), false);
});
