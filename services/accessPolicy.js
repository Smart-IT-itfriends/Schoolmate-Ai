/**
 * Вікові правила розділу «🎮 Перерва».
 * Усе рахується з поточного session.class (або session.grade), тож зміна класу
 * через «Перереєструватися» одразу перераховує доступ. Окремий прапорець не зберігається.
 */

const JUNIOR_MAX_GRADE = 3;
const SENIOR_MIN_GRADE = 4;
const SENIOR_MAX_GRADE = 11;
const DEFAULT_DAILY_LIMIT = 5;
const DEFAULT_BONUS_PER_ACTIVITY = 2;

const BREAK_BUTTON = '🎮 Перерва';
const FIRST_TEST_BUTTON = '🧠 Пройти перший тест';
const LUCK_ROUND_BUTTON = '🎯 Раунд удачі';
const CARD_CLUB_BUTTON = '🃏 Картковий клуб';
const DAILY_WHEEL_BUTTON = '🎡 Щоденне колесо';
const CARD_COLLECTION_BUTTON = '🃏 Колекція карток';
const QUESTS_BUTTON = '🏆 Квести';
const DUEL_BUTTON = '⚔️ Дуель знань';

const JUNIOR_ACTIVITIES = ['daily_wheel', 'card_collection', 'quests', 'duels'];
const FULL_ACTIVITIES = [
  ...JUNIOR_ACTIVITIES,
  'luck_round',
  'card_club',
  'global_chat',
  'private_chat',
];

const LOCKED_BREAK_MESSAGE = [
  '🎮 <b>Перерва</b> ще попереду — і це зовсім близько.',
  '',
  'Пройди <b>перший тест</b>, і розділ відкриється сам: ігри та чати.',
  'Один короткий тест — і можна відпочити між уроками.',
].join('\n');

function getGrade(session) {
  if (!session || typeof session !== 'object') {
    return null;
  }
  const raw = session.class != null && session.class !== '' ? session.class : session.grade;
  const grade = Number(raw);
  if (!Number.isFinite(grade)) {
    return null;
  }
  return Math.trunc(grade);
}

function getTestsCompleted(session) {
  const value = Number(session?.stats?.testsCompleted);
  if (!Number.isFinite(value) || value <= 0) {
    return 0;
  }
  return Math.floor(value);
}

function isJuniorGrade(grade) {
  return grade != null && grade >= 1 && grade <= JUNIOR_MAX_GRADE;
}

function isSeniorGrade(grade) {
  return grade != null && grade >= SENIOR_MIN_GRADE && grade <= SENIOR_MAX_GRADE;
}

function canAccessCardClub(session) {
  if (!isSeniorGrade(getGrade(session))) {
    return false;
  }
  return getTestsCompleted(session) >= 1;
}

function canAccessBreak(session) {
  const grade = getGrade(session);

  if (isJuniorGrade(grade)) {
    return {
      allowed: true,
      mode: 'junior',
      reason: null,
      message: null,
      button: null,
      activities: JUNIOR_ACTIVITIES.slice(),
      cardClub: false,
      luckRound: false,
      chats: false,
    };
  }

  if (isSeniorGrade(grade) && getTestsCompleted(session) >= 1) {
    return {
      allowed: true,
      mode: 'full',
      reason: null,
      message: null,
      button: null,
      activities: FULL_ACTIVITIES.slice(),
      cardClub: true,
      luckRound: true,
      chats: true,
    };
  }

  if (!isSeniorGrade(grade)) {
    return {
      allowed: false,
      mode: 'locked',
      reason: 'unknown_grade',
      message: 'Спочатку обери клас від 1 до 11 — тоді я покажу, що відкрито на перерві.',
      button: null,
      activities: [],
      cardClub: false,
      luckRound: false,
      chats: false,
    };
  }

  return {
    allowed: false,
    mode: 'locked',
    reason: 'needs_first_test',
    message: LOCKED_BREAK_MESSAGE,
    button: FIRST_TEST_BUTTON,
    activities: [],
    cardClub: false,
    luckRound: false,
    chats: false,
  };
}

function getGameBlock(session, game) {
  const access = canAccessBreak(session);
  const allowed = game === 'card_club' ? canAccessCardClub(session) : Boolean(access.luckRound);
  if (allowed) {
    return { allowed: true, reason: null, message: null, button: null };
  }

  if (access.mode === 'junior') {
    const message = game === 'card_club'
      ? '🃏 <b>Картковий клуб</b> відкриється з 4 класу. Зараз на перерві є щоденне колесо, колекція карток, квести та дуелі знань.'
      : '🎯 <b>Раунд удачі</b> відкриється з 4 класу після першого тесту. Зараз на перерві є щоденне колесо, колекція карток, квести та дуелі знань.';
    return { allowed: false, reason: 'junior_grade', message, button: null };
  }

  return {
    allowed: false,
    reason: access.reason,
    message: access.message,
    button: access.button,
  };
}

function accessDeniedOptions(block) {
  const options = { parse_mode: 'HTML' };
  if (block?.button) {
    options.reply_markup = {
      inline_keyboard: [[{ text: block.button, callback_data: 'break:first_test' }]],
    };
  }
  return options;
}

function breakSettings(config) {
  const settings = config?.breakAccess || config?.break || {};
  const base = Number(settings.dailyGameLimit);
  const bonus = Number(settings.bonusGamesPerActivity);
  return {
    dailyGameLimit: Number.isFinite(base) && base >= 0 ? Math.floor(base) : DEFAULT_DAILY_LIMIT,
    bonusGamesPerActivity: Number.isFinite(bonus) && bonus >= 0 ? Math.floor(bonus) : DEFAULT_BONUS_PER_ACTIVITY,
    timeZone: config?.exams?.defaultTimezone || 'Europe/Kyiv',
  };
}

function getTodayKey(now = new Date(), timeZone = 'Europe/Kyiv') {
  const date = now instanceof Date ? now : new Date(now || Date.now());
  const safeDate = Number.isNaN(date.getTime()) ? new Date() : date;
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: timeZone || 'Europe/Kyiv',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(safeDate);
  } catch {
    return safeDate.toISOString().slice(0, 10);
  }
}

function emptyBucket(date) {
  return {
    date,
    gamesPlayed: 0,
    testsCompleted: 0,
    duelsCompleted: 0,
  };
}

function readCount(value) {
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) {
    return 0;
  }
  return Math.floor(number);
}

function readDailyBucket(session, today) {
  const bucket = session?.dailyBreak;
  if (!bucket || bucket.date !== today) {
    return emptyBucket(today);
  }
  return {
    date: today,
    gamesPlayed: readCount(bucket.gamesPlayed),
    testsCompleted: readCount(bucket.testsCompleted),
    duelsCompleted: readCount(bucket.duelsCompleted),
  };
}

function describeDailyGames(session, config, now = new Date()) {
  const settings = breakSettings(config);
  const timeZone = session?.timezone || settings.timeZone;
  const today = getTodayKey(now, timeZone);
  const bucket = readDailyBucket(session, today);
  const bonusActivities = bucket.testsCompleted + bucket.duelsCompleted;
  const limit = settings.dailyGameLimit + bonusActivities * settings.bonusGamesPerActivity;
  const remaining = Math.max(0, limit - bucket.gamesPlayed);
  return {
    today,
    bucket,
    limit,
    remaining,
    bonus: settings.bonusGamesPerActivity,
  };
}

function getDailyGamesRemaining(session, config, now = new Date()) {
  if (!session) {
    return 0;
  }
  return describeDailyGames(session, config, now).remaining;
}

function formatDailyLimitMessage(limit, bonus) {
  return [
    'Сьогодні партії в міні-іграх закінчились.',
    `Денний ліміт: <b>${limit}</b>.`,
    '',
    `Пройди тест або дуель знань — і ліміт збільшиться на <b>${bonus}</b>.`,
    'Завтра лічильник почнеться знову.',
  ].join('\n');
}

function ensureDailyBreak(session, config, now) {
  const info = describeDailyGames(session, config, now);
  if (!session.dailyBreak || session.dailyBreak.date !== info.today) {
    session.dailyBreak = emptyBucket(info.today);
  } else {
    session.dailyBreak.gamesPlayed = readCount(session.dailyBreak.gamesPlayed);
    session.dailyBreak.testsCompleted = readCount(session.dailyBreak.testsCompleted);
    session.dailyBreak.duelsCompleted = readCount(session.dailyBreak.duelsCompleted);
  }
  return session.dailyBreak;
}

function recordDailyTest(session, config, now = new Date()) {
  if (!session) {
    return null;
  }
  const bucket = ensureDailyBreak(session, config, now);
  bucket.testsCompleted += 1;
  return bucket;
}

function recordDailyDuel(session, config, now = new Date()) {
  if (!session) {
    return null;
  }
  const bucket = ensureDailyBreak(session, config, now);
  bucket.duelsCompleted += 1;
  return bucket;
}

function reserveDailyGame(session, config, now = new Date()) {
  if (!session) {
    return { ok: false, remaining: 0, message: 'Спочатку заверши реєстрацію через /start' };
  }
  const info = describeDailyGames(session, config, now);
  if (info.remaining <= 0) {
    return {
      ok: false,
      remaining: 0,
      limit: info.limit,
      message: formatDailyLimitMessage(info.limit, info.bonus),
    };
  }
  const bucket = ensureDailyBreak(session, config, now);
  bucket.gamesPlayed += 1;
  return {
    ok: true,
    remaining: info.remaining - 1,
    limit: info.limit,
  };
}

function refundDailyGame(session, config, now = new Date()) {
  if (!session?.dailyBreak) {
    return;
  }
  const info = describeDailyGames(session, config, now);
  if (session.dailyBreak.date === info.today && session.dailyBreak.gamesPlayed > 0) {
    session.dailyBreak.gamesPlayed -= 1;
  }
}

module.exports = {
  BREAK_BUTTON,
  FIRST_TEST_BUTTON,
  LUCK_ROUND_BUTTON,
  CARD_CLUB_BUTTON,
  DAILY_WHEEL_BUTTON,
  CARD_COLLECTION_BUTTON,
  QUESTS_BUTTON,
  DUEL_BUTTON,
  JUNIOR_ACTIVITIES,
  FULL_ACTIVITIES,
  canAccessCardClub,
  canAccessBreak,
  getGameBlock,
  accessDeniedOptions,
  getDailyGamesRemaining,
  getTodayKey,
  recordDailyTest,
  recordDailyDuel,
  reserveDailyGame,
  refundDailyGame,
};
