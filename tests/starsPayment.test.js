const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'schoolmate-stars-'));
process.env.USERS_FILE = path.join(dir, 'users.json');
process.env.TRANSACTIONS_FILE = path.join(dir, 'transactions.json');
process.env.ANALYTICS_FILE = path.join(dir, 'analytics.json');

const userService = require('../services/userService');
const premiumService = require('../services/premiumService');
const economyService = require('../services/economyService');
const analyticsService = require('../services/analyticsService');

function sessionFor(userId) {
  const session = {
    step: 'completed',
    name: 'Тест',
    class: 8,
    xp: 10,
    coins: 40,
    stats: userService.getDefaultStats(),
    premiumUntil: null,
  };
  userService.saveSession(userId, session);
  return userService.getSession(userId);
}

test('successful_payment grants 30 days of Premium and records stars', () => {
  const userId = 'stars-user';
  const session = sessionFor(userId);
  const now = Date.parse('2026-12-06T12:00:00Z');

  const result = premiumService.applySuccessfulPayment({
    userId,
    session,
    now,
    payment: {
      currency: 'XTR',
      total_amount: 100,
      invoice_payload: premiumService.premiumPayload(userId),
      telegram_payment_charge_id: 'charge-1',
    },
  });

  assert.equal(result.ok, true);
  assert.equal(result.premium, true);
  assert.equal(result.premiumUntil, new Date(now + 30 * 24 * 60 * 60 * 1000).toISOString());
  assert.equal(session.coins, 40);

  const txs = economyService.listTransactions(userId);
  assert.equal(txs.length, 1);
  assert.equal(txs[0].currency, 'stars');
  assert.equal(txs[0].amount, 100);
  assert.equal(txs[0].reason, 'premium_purchase');

  const events = analyticsService.listEvents(userId, 'premium_purchased');
  assert.equal(events.length, 1);
  assert.equal(events[0].payload.days, 30);
  assert.equal(events[0].payload.chargeId, 'charge-1');

  const firstUntil = session.premiumUntil;
  const again = premiumService.applySuccessfulPayment({
    userId,
    session,
    now: Date.parse('2026-12-07T12:00:00Z'),
    payment: {
      currency: 'XTR',
      total_amount: 100,
      invoice_payload: 'premium30:stars-user',
      telegram_payment_charge_id: 'charge-1',
    },
  });
  assert.equal(again.duplicate, true);
  assert.equal(session.premiumUntil, firstUntil);
  assert.equal(economyService.listTransactions(userId).length, 1);
  assert.equal(analyticsService.listEvents(userId, 'premium_purchased').length, 1);
});

test('an active Premium is extended from its current end, and a donation is not Premium', () => {
  const userId = 'extend-user';
  const session = sessionFor(userId);
  const now = Date.parse('2026-12-06T12:00:00Z');
  session.premiumUntil = new Date(now + 5 * 24 * 60 * 60 * 1000).toISOString();

  const extended = premiumService.applySuccessfulPayment({
    userId,
    session,
    now,
    payment: {
      currency: 'XTR',
      total_amount: 100,
      invoice_payload: 'premium30:extend-user',
      telegram_payment_charge_id: 'charge-2',
    },
  });
  assert.equal(
    extended.premiumUntil,
    new Date(now + 35 * 24 * 60 * 60 * 1000).toISOString()
  );

  const donor = sessionFor('donor');
  const before = donor.premiumUntil;
  const donation = premiumService.applySuccessfulPayment({
    userId: 'donor',
    session: donor,
    now,
    payment: {
      currency: 'XTR',
      total_amount: 50,
      invoice_payload: 'donate:donor',
      telegram_payment_charge_id: 'charge-3',
    },
  });
  assert.equal(donation.premium, false);
  assert.equal(donor.premiumUntil, before);
  assert.equal(economyService.listTransactions('donor')[0].reason, 'donation');
  assert.equal(analyticsService.listEvents('donor', 'premium_purchased').length, 0);
});

test('analyticsService stores pilot events', () => {
  const event = analyticsService.trackEvent('pilot-1', 'registration', { class: 7 });
  assert.equal(event.eventName, 'registration');
  assert.equal(analyticsService.listEvents('pilot-1', 'registration')[0].payload.class, 7);
  analyticsService.trackEvent('pilot-1', 'test_completed', { score: 3 });
  analyticsService.trackEvent('pilot-1', 'break_unlocked', { grade: 7 });
  analyticsService.trackEvent('pilot-1', 'duel_finished', { outcome: 'win' });
  assert.equal(analyticsService.listEvents('pilot-1').length, 4);
});

test.after(() => {
  fs.rmSync(dir, { recursive: true, force: true });
});
