const test = require('node:test');
const assert = require('node:assert/strict');
const accessPolicy = require('../services/accessPolicy');
const { buildBreakKeyboard } = require('../keyboards');

const {
  canAccessCardClub,
  canAccessBreak,
  getDailyGamesRemaining,
  getTodayKey,
  reserveDailyGame,
  recordDailyTest,
  recordDailyDuel,
} = accessPolicy;

const NOW = new Date('2026-12-06T12:00:00+02:00');
const TODAY = getTodayKey(NOW, 'Europe/Kyiv');
const config = {
  breakAccess: {
    dailyGameLimit: 5,
    bonusGamesPerActivity: 2,
  },
  exams: { defaultTimezone: 'Europe/Kyiv' },
};

function makeSession(overrides = {}) {
  const stats = { testsCompleted: 0, duelsPlayed: 0, ...(overrides.stats || {}) };
  const dailyBreak = overrides.dailyBreak === undefined
    ? { date: TODAY, gamesPlayed: 0, testsCompleted: 0, duelsCompleted: 0 }
    : overrides.dailyBreak;
  return {
    class: overrides.class ?? 5,
    grade: overrides.grade,
    timezone: 'Europe/Kyiv',
    stats,
    dailyBreak,
  };
}

function buttonLabels(markup) {
  return markup.reply_markup.keyboard.flat();
}

test('grades 1-3 never see the card club, even after many tests', () => {
  for (const grade of [1, 2, 3]) {
    const session = makeSession({ class: grade, stats: { testsCompleted: 8 } });
    assert.equal(canAccessCardClub(session), false);

    const access = canAccessBreak(session);
    assert.equal(access.allowed, true);
    assert.equal(access.mode, 'junior');
    assert.equal(access.cardClub, false);
    assert.equal(access.luckRound, false);
    assert.deepEqual(access.activities, ['daily_wheel', 'card_collection', 'quests', 'duels']);
    assert.equal(access.button, null);
  }
});

test('grades 4-11 stay locked until the first completed test', () => {
  for (const grade of [4, 7, 11]) {
    const session = makeSession({ class: grade, stats: { testsCompleted: 0 } });
    assert.equal(canAccessCardClub(session), false);

    const access = canAccessBreak(session);
    assert.equal(access.allowed, false);
    assert.equal(access.mode, 'locked');
    assert.equal(access.reason, 'needs_first_test');
    assert.equal(access.button, '🧠 Пройти перший тест');
    assert.match(access.message, /перший тест/);
    assert.match(access.message, /Перерва/);
    assert.doesNotMatch(access.message, /казино|ставк/i);
  }
});

test('grades 4-11 open the full break after the first test', () => {
  for (const grade of [4, 7, 11]) {
    const session = makeSession({ class: grade, stats: { testsCompleted: 1 } });
    assert.equal(canAccessCardClub(session), true);

    const access = canAccessBreak(session);
    assert.equal(access.allowed, true);
    assert.equal(access.mode, 'full');
    assert.equal(access.cardClub, true);
    assert.equal(access.luckRound, true);
    assert.equal(access.chats, true);
    assert.ok(access.activities.includes('card_club'));
    assert.ok(access.activities.includes('global_chat'));
  }
});

test('changing class from 3 to 4 recalculates access from the new grade', () => {
  const ready = makeSession({ class: 3, stats: { testsCompleted: 1 } });
  assert.equal(canAccessCardClub(ready), false);
  assert.equal(canAccessBreak(ready).mode, 'junior');

  ready.class = 4;
  assert.equal(canAccessCardClub(ready), true);
  assert.equal(canAccessBreak(ready).mode, 'full');
  assert.equal(canAccessBreak(ready).allowed, true);

  const waiting = makeSession({ class: 3, stats: { testsCompleted: 0 } });
  waiting.class = 6;
  assert.equal(canAccessCardClub(waiting), false);
  const locked = canAccessBreak(waiting);
  assert.equal(locked.allowed, false);
  assert.equal(locked.reason, 'needs_first_test');
  assert.equal(locked.button, '🧠 Пройти перший тест');
});

test('moving back to grades 1-3 hides the card club again', () => {
  const session = makeSession({ class: 8, stats: { testsCompleted: 4 } });
  assert.equal(canAccessCardClub(session), true);
  session.class = 2;
  assert.equal(canAccessCardClub(session), false);
  assert.equal(canAccessBreak(session).mode, 'junior');
});

test('grade is used when class is missing, and class wins when both exist', () => {
  assert.equal(canAccessCardClub({ grade: 2, stats: { testsCompleted: 5 } }), false);
  assert.equal(canAccessCardClub({ grade: 6, stats: { testsCompleted: 1 } }), true);

  const session = makeSession({ class: 3, stats: { testsCompleted: 2 } });
  session.grade = 9;
  assert.equal(canAccessCardClub(session), false);
});

test('break keyboard hides the card club for grades 1-3 and shows it after grade 4 with a test', () => {
  const juniorButtons = buttonLabels(buildBreakKeyboard(canAccessBreak(makeSession({
    class: 2,
    stats: { testsCompleted: 3 },
  }))));
  assert.equal(juniorButtons.includes('🃏 Картковий клуб'), false);
  assert.equal(juniorButtons.includes('🎯 Раунд удачі'), false);
  assert.ok(juniorButtons.includes('🎡 Щоденне колесо'));
  assert.ok(juniorButtons.includes('🃏 Колекція карток'));
  assert.ok(juniorButtons.includes('🏆 Квести'));
  assert.ok(juniorButtons.includes('⚔️ Дуель знань'));

  const lockedButtons = buttonLabels(buildBreakKeyboard(canAccessBreak(makeSession({
    class: 5,
    stats: { testsCompleted: 0 },
  }))));
  assert.deepEqual(lockedButtons, ['🧠 Пройти перший тест', '⬅️ Назад']);

  const openButtons = buttonLabels(buildBreakKeyboard(canAccessBreak(makeSession({
    class: 5,
    stats: { testsCompleted: 1 },
  }))));
  assert.ok(openButtons.includes('🃏 Картковий клуб'));
  assert.ok(openButtons.includes('🎯 Раунд удачі'));
  assert.ok(openButtons.includes('🌐 Глобальний чат'));
});

test('daily limit is 5 parties plus 2 for each test or duel completed today', () => {
  const session = makeSession({ class: 7, stats: { testsCompleted: 3 } });
  assert.equal(getDailyGamesRemaining(session, config, NOW), 5);

  session.dailyBreak.gamesPlayed = 5;
  assert.equal(getDailyGamesRemaining(session, config, NOW), 0);

  session.dailyBreak.testsCompleted = 1;
  assert.equal(getDailyGamesRemaining(session, config, NOW), 2);

  session.dailyBreak.duelsCompleted = 1;
  assert.equal(getDailyGamesRemaining(session, config, NOW), 4);

  session.dailyBreak.gamesPlayed = 9;
  assert.equal(getDailyGamesRemaining(session, config, NOW), 0);
});

test('parties from another day do not reduce today limit', () => {
  const session = makeSession({
    class: 8,
    stats: { testsCompleted: 4 },
    dailyBreak: {
      date: '2000-01-01',
      gamesPlayed: 20,
      testsCompleted: 3,
      duelsCompleted: 3,
    },
  });
  const snapshot = JSON.stringify(session);
  assert.equal(getDailyGamesRemaining(session, config, NOW), 5);
  assert.equal(JSON.stringify(session), snapshot);
});

test('reserve blocks the next party at the limit and a duel today adds two more', () => {
  const session = makeSession({
    class: 6,
    stats: { testsCompleted: 1 },
    dailyBreak: { date: TODAY, gamesPlayed: 5, testsCompleted: 0, duelsCompleted: 0 },
  });

  const blocked = reserveDailyGame(session, config, NOW);
  assert.equal(blocked.ok, false);
  assert.equal(blocked.remaining, 0);
  assert.equal(session.dailyBreak.gamesPlayed, 5);
  assert.match(blocked.message, /парті/);
  assert.doesNotMatch(blocked.message, /казино|ставк/i);

  recordDailyDuel(session, config, NOW);
  const next = reserveDailyGame(session, config, NOW);
  assert.equal(next.ok, true);
  assert.equal(getDailyGamesRemaining(session, config, NOW), 1);
});

test('a test completed today adds two bonus parties on top of parties already played', () => {
  const session = makeSession({ class: 9, stats: { testsCompleted: 1 } });
  assert.equal(reserveDailyGame(session, config, NOW).ok, true);
  assert.equal(getDailyGamesRemaining(session, config, NOW), 4);

  recordDailyTest(session, config, NOW);
  assert.equal(session.stats.testsCompleted, 1);
  assert.equal(getDailyGamesRemaining(session, config, NOW), 6);
});

test('custom daily limit from config is respected', () => {
  const session = makeSession({
    class: 10,
    stats: { testsCompleted: 1 },
    dailyBreak: { date: TODAY, gamesPlayed: 1, testsCompleted: 1, duelsCompleted: 0 },
  });
  const custom = {
    breakAccess: { dailyGameLimit: 1, bonusGamesPerActivity: 3 },
  };
  assert.equal(getDailyGamesRemaining(session, custom, NOW), 3);
});
