const { getSubjectsForClass } = require('../subjects');
const {
  BREAK_BUTTON,
  LUCK_ROUND_BUTTON,
  CARD_CLUB_BUTTON,
  DAILY_WHEEL_BUTTON,
  CARD_COLLECTION_BUTTON,
  QUESTS_BUTTON,
  DUEL_BUTTON,
} = require('../services/accessPolicy');

const mainKeyboard = {
  reply_markup: {
    keyboard: [
      ['📚 Навчання', '🏆 Нагороди'],
      [BREAK_BUTTON, '⚙️ Сервіс'],
    ],
    resize_keyboard: true,
    one_time_keyboard: false,
  },
};

const educationKeyboard = {
  reply_markup: {
    keyboard: [
      ['📚 Пояснити тему', '📄 Шпаргалка'],
      ['🧠 Створити тест', '⚔️ Дуель знань'],
      ['📊 Статистика', '📈 Мій прогрес', '👤 Мій профіль'],
      ['🏆 Квести', '📖 Предмети', '📝 Додати КР'],
      ['📅 Мої КР', '📂 Мої шпаргалки'],
      ['⬅️ Назад'],
    ],
    resize_keyboard: true,
    one_time_keyboard: false,
  },
};

const rewardsKeyboard = {
  reply_markup: {
    keyboard: [
      ['🎁 Забрати нагороду', DAILY_WHEEL_BUTTON, '⭐ Premium'],
      ['🛒 Магазин XP', '🏆 Лідерборд', '⬅️ Назад'],
    ],
    resize_keyboard: true,
    one_time_keyboard: false,
  },
};

const entertainmentKeyboard = {
  reply_markup: {
    keyboard: [
      ['👥 Запросити друга', '🌐 Глобальний чат', '💬 Приватний чат'],
      [LUCK_ROUND_BUTTON, CARD_CLUB_BUTTON],
      [DAILY_WHEEL_BUTTON, '⚙️ Допомога', '⬅️ Назад'],
    ],
    resize_keyboard: true,
    one_time_keyboard: false,
  },
};

function buildBreakKeyboard(access) {
  if (!access?.allowed) {
    const rows = [];
    if (access?.button) {
      rows.push([access.button]);
    }
    rows.push(['⬅️ Назад']);
    return {
      reply_markup: {
        keyboard: rows,
        resize_keyboard: true,
        one_time_keyboard: false,
      },
    };
  }

  if (access.mode === 'junior') {
    return {
      reply_markup: {
        keyboard: [
          [DAILY_WHEEL_BUTTON, CARD_COLLECTION_BUTTON],
          [QUESTS_BUTTON, DUEL_BUTTON],
          ['⬅️ Назад'],
        ],
        resize_keyboard: true,
        one_time_keyboard: false,
      },
    };
  }

  return entertainmentKeyboard;
}

const serviceKeyboard = {
  reply_markup: {
    keyboard: [
      ['⚙️ Допомога', '💬 Підтримка / Запитання', '💛 Підтримати проєкт'],
      ['🔄 Перереєструватися'],
      ['⬅️ Назад'],
    ],
    resize_keyboard: true,
    one_time_keyboard: false,
  },
};

const backKeyboard = {
  reply_markup: {
    keyboard: [['⬅️ Повернутися в меню']],
    resize_keyboard: true,
  },
};

function buildSubjectActionKeyboard() {
  return {
    reply_markup: {
      keyboard: [
        ['📚 Пояснити тему', '📄 Шпаргалка'],
        ['🧠 Створити тест', '⚔️ Дуель знань'],
        ['📋 Головне меню'],
      ],
      resize_keyboard: true,
      one_time_keyboard: false,
    },
  };
}

function getActionKeyboard(session) {
  if (session && session.selectedSubject) {
    return buildSubjectActionKeyboard();
  }

  return backKeyboard;
}

function buildSubjectsKeyboard(classNum) {
  const subjects = getSubjectsForClass(classNum);
  const rows = [];

  for (let i = 0; i < subjects.length; i += 2) {
    rows.push(subjects.slice(i, i + 2));
  }

  rows.push(['📝 Додати КР', '📅 Мої КР']);
  rows.push(['📋 Головне меню', '🔄 Перереєструватися']);

  return {
    reply_markup: {
      keyboard: rows,
      resize_keyboard: true,
      one_time_keyboard: false,
    },
  };
}

module.exports = {
  mainKeyboard,
  educationKeyboard,
  rewardsKeyboard,
  entertainmentKeyboard,
  buildBreakKeyboard,
  serviceKeyboard,
  backKeyboard,
  getActionKeyboard,
  buildSubjectActionKeyboard,
  buildSubjectsKeyboard,
};
