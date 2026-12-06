// Configuration for Schoolmate-Ai Bot

function parseAdminIds(raw) {
  return String(raw || '')
    .split(',')
    .map((id) => id.trim())
    .filter((id) => /^[0-9]+$/.test(id));
}

module.exports = {
  // Replace with your Telegram Bot Token from BotFather
  TELEGRAM_TOKEN: process.env.TELEGRAM_TOKEN || 'YOUR_BOT_TOKEN_HERE',

  punishment: {
    softThresholdHours: 24,
    hardThresholdDays: 3,
    xpPenalty: 50,
    freezeItemCost: 100,
    riskThresholdHours: 18,
    checkIntervalHours: 6,
  },

  exams: {
    defaultTimezone: 'Europe/Kyiv',
    checkIntervalMinutes: 1,
    reminderWindowMinutes: 10,
    reminders: [
      { field: 'notified2d', offsetMs: 2 * 24 * 60 * 60 * 1000, messageKey: 'examReminder2d' },
      { field: 'notified1d', offsetMs: 24 * 60 * 60 * 1000, messageKey: 'examReminder1d' },
      { field: 'notified2h', offsetMs: 2 * 60 * 60 * 1000, messageKey: 'examReminder2h' },
    ],
  },

  quiz: {
    xpPerCorrect: 5,
    allowedCounts: [3, 5, 7, 10],
    difficulties: ['easy', 'medium', 'hard'],
  },

  cheatsheet: {
    cost: 500,
    /** Текст має вміщатися на маленький аркуш / один екран для фото */
    maxChars: 650,
    maxLines: 14,
    maxBulletPoints: 8,
  },

  premium: {
    // Comma-separated IDs can also be set via PREMIUM_USER_IDS in .env
    maxPhotoBytes: 8 * 1024 * 1024,
    maxVoiceBytes: 4 * 1024 * 1024,
    // Shop products: id, label, days, cost (XP)
    products: [
      { id: 'premium_7', label: 'Premium — 7 днів', days: 7, cost: 2000 },
      { id: 'premium_30', label: 'Premium — 30 днів', days: 30, cost: 0, stars: true },
      { id: 'premium_donation', label: 'Підтримати проєкт', days: 0, cost: 0, donation: true },
    ],
    starsPrice: Number(process.env.PREMIUM_STARS_PRICE) > 0 ? Number(process.env.PREMIUM_STARS_PRICE) : 100,
    donationStarsPrice: Number(process.env.DONATION_STARS_PRICE) > 0 ? Number(process.env.DONATION_STARS_PRICE) : 50,
    donationUrl: process.env.DONATION_URL || process.env.PREMIUM_DONATION_URL || 'https://t.me/SchoolmateSupport',
    donationCardText: process.env.DONATION_CARD_TEXT || '',
  },

  referral: {
    referrerReward: 50,
    refereeReward: 25,
    maxReferralsPerDay: 5,
    maxReferralsTotal: 0,
  },

  /** XP is learning-only. Coins pay for mini-games and cosmetics. */
  economy: {
    explainTopicXp: 10,
    explainTopicCoins: 10,
    coinsPerXp: 1,
    dailyBuffCoins: 20,
  },

  aiQuota: {
    freeTextPerDay: 10,
    premiumTextPerDay: 100,
    timezone: 'Europe/Kyiv',
  },

  admin: {
    allowedIds: parseAdminIds(process.env.ADMIN_IDS),
    auditLogFile: 'data/admin_audit.log',
    activeMinutes: 15,
  },

  support: {},

  privateChat: {
    matchmakingTimeoutMs: 90000,
    animationRateLimitMs: 3000,
    maxAnimationBytes: 3 * 1024 * 1024,
    mediaDefaults: {
      allowStickers: true,
      allowVoice: true,
      allowAnimations: true,
    },
  },

  animations: {
    mediaRateLimitMs: 3000,
    maxUserAnimationBytes: 3 * 1024 * 1024,
    warmupChatId: process.env.ANIMATION_WARMUP_CHAT_ID || null,
    assets: {},
  },

  globalChat: {
    port: Number(process.env.GLOBAL_CHAT_PORT || 3002),
    historyLimit: 40,
    maxMessageLength: 250,
    slowModeSeconds: 4,
    onlineTimeoutSeconds: 120,
    heartbeatIntervalSeconds: 25,
    defaultMuteMinutes: 30,
    blockLinks: true,
    profanityWords: [],
  },

  roulette: {
    minBet: 5,
    maxBet: 5000,
    winMultiplier: 1.5,
    presetBets: [10, 25, 50, 100, 250, 500],
  },

  poker: {
    minBet: 5,
    maxBet: 5000,
    winMultiplier: 1.5,
    presetBets: [10, 25, 50, 100, 250, 500],
    tieRefund: true,
  },

  /** Денний ліміт партій у міні-іграх: 5 + 2 за кожен тест або дуель сьогодні. */
  breakAccess: {
    dailyGameLimit: 5,
    bonusGamesPerActivity: 2,
  },

  dailySpin: {
    freezeFallbackCoins: 15,
    rewards: [
      { id: 'nothing', label: 'Нічого 😔', weight: 35, type: 'none' },
      { id: 'coins_10', label: '+10 монет', weight: 40, type: 'coins', amount: 10 },
      { id: 'coins_25', label: '+25 монет', weight: 10, type: 'coins', amount: 25 },
      { id: 'coins_50', label: '+50 монет', weight: 5, type: 'coins', amount: 50 },
      { id: 'freeze', label: '🧊 Заморозка стріку', weight: 10, type: 'freeze' },
    ],
  },

  /** Магазин за XP: картки, підказки в тестах, кастомізація */
  xpShop: {
    categories: [
      { id: 'cards', emoji: '🃏', title: 'Картки' },
      { id: 'hints', emoji: '💡', title: 'Підказки в тестах' },
      { id: 'custom', emoji: '✨', title: 'Кастомізація' },
      { id: 'premium', emoji: '⭐', title: 'Пробний Premium' },
    ],
    cardCatalog: {
      math_star: { title: '⭐ Math Star', rarity: 'звичайна', emoji: '⭐' },
      book_worm: { title: '📚 Book Worm', rarity: 'звичайна', emoji: '📚' },
      quiz_king: { title: '👑 Quiz King', rarity: 'рідкісна', emoji: '👑' },
      duel_hero: { title: '⚔️ Duel Hero', rarity: 'рідкісна', emoji: '⚔️' },
      schoolmate_legend: { title: '🚀 Легенда SchoolMate', rarity: 'легендарна', emoji: '🚀' },
    },
    cardPackPool: ['math_star', 'book_worm', 'quiz_king', 'duel_hero'],
    products: [
      {
        id: 'card_pack_starter',
        category: 'cards',
        label: 'Набір «Старт» — 3 випадкові картки',
        cost: 150,
        type: 'card_pack',
        count: 3,
      },
      {
        id: 'card_legend',
        category: 'cards',
        label: 'Картка «Легенда SchoolMate»',
        cost: 350,
        type: 'card',
        cardId: 'schoolmate_legend',
      },
      {
        id: 'hints_5',
        category: 'hints',
        label: '5 підказок для тестів',
        cost: 75,
        type: 'hint_pack',
        amount: 5,
      },
      {
        id: 'hints_15',
        category: 'hints',
        label: '15 підказок для тестів',
        cost: 180,
        type: 'hint_pack',
        amount: 15,
      },
      {
        id: 'emoji_schoolmate',
        category: 'custom',
        label: 'Смайли SchoolMate (бейдж у профілі)',
        cost: 120,
        type: 'emoji_pack',
        packId: 'schoolmate_smile',
        profileBadge: '🎓✨',
      },
      {
        id: 'emoji_fire',
        category: 'custom',
        label: 'Смайли «Вогонь» (бейдж у профілі)',
        cost: 120,
        type: 'emoji_pack',
        packId: 'fire_mood',
        profileBadge: '🔥💪',
      },
      {
        id: 'premium_trial',
        category: 'premium',
        label: 'Пробний Premium (1–3 дні)',
        cost: 250,
        type: 'premium_days',
        days: 3,
      },
      {
        id: 'sticker_schoolmate',
        category: 'custom',
        label: 'Фірмові стікери SchoolMate (3 шт.)',
        cost: 200,
        type: 'sticker_pack',
        packId: 'schoolmate_stickers',
        /** file_id з Telegram після завантаження стікерів у бота; порожньо = emoji-заглушки */
        stickerFileIds: [],
        fallbackEmojis: ['🎓', '✨', '🚀'],
      },
    ],
  },

  ranks: {
    base: 100,
    maxLevel: 10000,
    titles: [
      { level: 1, title: 'Новачок', badge: '🌱' },
      { level: 2, title: 'Учень', badge: '📘' },
      { level: 3, title: 'Знавець', badge: '🎓' },
      { level: 4, title: 'Майстер', badge: '🏅' },
      { level: 5, title: 'Легенда', badge: '🚀' },
    ],
    customThresholds: [],
  },

  duel: {
    questionCount: 5,
    answerTimeoutMs: 20000,
    matchmakingTimeoutMs: 60000,
    inviteTtlMs: 15 * 60 * 1000,
    basePoints: 100,
    maxSpeedBonus: 50,
    aiCorrectChance: 0.7,
    xpWin: 25,
    xpDraw: 10,
    xpLoss: 5,
    rating: { win: 15, loss: -5, draw: 5, min: 0 },
  },

  // Bot messages
  messages: {
    start: 'Привіт 👋 Ласкаво просимо до Schoolmate AI!\n\nЯ допоможу тобі з навчанням. Вибери, що тебе цікавить:',
    explainTopic: 'Яку тему ти хочеш розібрати? Напиши назву теми або номер параграфа.\n\nПотім можна уточнити: «поясни простіше» або «дай ще приклад». Нову тему починай кнопкою «🔄 Почати нову тему».',
    explainFollowUp: '⏳ Уточнюю пояснення...',
    explainNewTopic: '🔄 Починаємо нову тему.\n\nНапиши назву теми або номер параграфа.',
    explainCached: '⚡ Відповідь із бази знань',
    aiQuotaFreeExceeded: '⏳ <b>Денний ліміт AI вичерпано</b>\n\nБезкоштовно доступно <b>{limit}</b> текстових пояснень на день. Сьогодні вони вже використані.\n\n⭐ <b>Premium</b> дає <b>100</b> запитів на день, а ще розбір фото, голосу та відео.',
    aiQuotaPremiumExceeded: '⏳ <b>Денний ліміт AI вичерпано</b>\n\nСьогодні вже використано <b>{limit}</b> текстових запитів Premium. Нові з’являться завтра.',
    createTest: '🧠 <b>Створення тесту</b>\n\nAI згенерує тест із варіантами відповідей за твоєю темою або матеріалом.',
    quizAskTopic: '🧠 <b>Створення тесту</b>\n\nНапиши <b>тему</b> або надішли <b>навчальний матеріал</b> (текст чи .txt/.md файл).\n\nПриклад: <i>Фотосинтез</i> або встав текст параграфа.\n\n<i>Скасувати: «⬅️ Повернутися в меню»</i>',
    quizAskCount: '📊 Скільки запитань згенерувати?\n\nОбери кнопку або напиши число: <b>3</b>, <b>5</b>, <b>7</b> або <b>10</b>.',
    quizAskDifficulty: '🎯 Обери рівень складності:\n\n🟢 Легкий · 🟡 Середній · 🔴 Складний\n\nАбо напиши: <i>легкий</i> / <i>середній</i> / <i>складний</i>.',
    quizGenerating: '⏳ Генерую тест за допомогою AI... Це може зайняти кілька секунд.',
    quizReady: '✅ Тест готовий!\nЗапитань: <b>{count}</b>\nСкладність: <b>{difficulty}</b>\n\nПочинаємо 👇',
    cheatsheetAskTopic: '📄 <b>Шпаргалка</b>\n\nНапиши тему або параграф, за яким AI зробить коротку шпаргалку. Коштує <b>{cost} XP</b>.',
    cheatsheetAskSubject: '📄 <b>Нова шпаргалка</b> · <b>{cost} XP</b>\n\nСпочатку напиши <b>предмет</b>.\n\n<i>AI зробить короткий текст, який зручно сфотографувати на телефон.</i>',
    cheatsheetAskTopicStep: '📌 Предмет: <b>{subject}</b>\n\nНапиши <b>тему</b>.\n\nОтримаєш компактну шпаргалку (кілька рядків) — зручно сфоткати.\n\nЗ рахунку спишеться <b>{cost} XP</b>.',
    cheatsheetSubjectTooShort: 'Назва предмета занадто коротка. Напиши мінімум 2 символи.',
    cheatsheetTopicTooShort: 'Тема занадто коротка. Напиши мінімум 2 символи.',
    cheatsheetMyListIntro: '📂 <b>Мої шпаргалки</b> · усього: <b>{count}</b>\n\nНижче — повний текст кожної збереженої шпаргалки.\n\nЩоб створити нову — «➕ Створити шпаргалку ({cost} XP)».',
    cheatsheetListFooter: '—\n<i>Кінець списку.</i> Можеш створити ще одну шпаргалку кнопкою знизу 👇',
    cheatsheetGenerateError: '❌ Не вдалося згенерувати шпаргалку. Спробуй іншу тему пізніше.',
    cheatsheetGenerating: '⏳ Готую шпаргалку... Це може зайняти кілька секунд.',
    cheatsheetCreated: '✅ Шпаргалка готова! Твоя нова шпаргалка збережена в меню «Мої шпаргалки».',
    cheatsheetInsufficientXp: '❌ Недостатньо XP. Шпаргалка коштує {cost} XP. Зароби більше XP і спробуй знову.',
    cheatsheetListTitle: '📄 <b>Мої шпаргалки</b>\n\n{content}',
    cheatsheetListEmpty: '📄 У тебе поки немає шпаргалок.\n\nНатисни «➕ Створити шпаргалку ({cost} XP)», введи предмет і тему — AI згенерує шпаргалку.',
    quizGenerateError: '❌ Не вдалося згенерувати тест. Спробуй іншу тему або матеріал пізніше.',
    quizTopicTooShort: 'Тема або матеріал занадто короткі. Напиши мінімум 2 символи.',
    quizUnsupportedFile: '📄 Поки підтримуються текстові файли (<b>.txt</b>, <b>.md</b>, <b>.csv</b>).\nАбо просто встав текст повідомленням.',
    quizFileTooLarge: '📄 Файл занадто великий. Надішли файл до 200 КБ або встав текст.',
    quizReadingFile: '📄 Читаю файл...',
    quizFileReadError: '❌ Не вдалося прочитати файл. Спробуй інший файл або встав текст.',
    quizWaitGenerating: '⏳ Зачекай, тест ще генерується...',
    quizUseButtons: '☝️ Обери варіант відповіді кнопками під запитанням.',
    quizHintUsed: '💡 <b>Підказка:</b> прибрано 2 хибні варіанти. Обери відповідь 👇',
    quizHintNoTokens: '❌ Немає підказок. Купи в «🛒 Магазин XP» → «💡 Підказки в тестах».',
    xpShopIntro:
      '🛒 <b>Магазин</b>\n\nБаланс: <b>{balance} 🪙</b>\n\nКартки, підказки, бейджі, стікери і пробний Premium купуються за <b>монети</b>. Навчальний XP не списується.\n\n🃏 <b>Картки</b> — колекційні картки SchoolMate\n💡 <b>Підказки</b> — у тестах прибирають 2 хибні варіанти\n✨ <b>Кастомізація</b> — бейджі в профілі та фірмові стікери\n⭐ <b>Пробний Premium (1–3 дні)</b> — короткий доступ за монети\n\nОбери категорію 👇',
    xpShopCategory: '🛒 <b>{title}</b>\n\nБаланс: <b>{balance} 🪙</b>\n\nОбери товар:',
    xpShopConfirm: '🛒 <b>{label}</b>\n\nЦіна: <b>{cost} монет</b>\nТвій баланс: <b>{balance} 🪙</b>\n\nПідтвердити покупку?',
    xpShopSuccess: '✅ Куплено: <b>{label}</b>\n\nНовий баланс: <b>{balance} 🪙</b>',
    xpShopInsufficient: '❌ Недостатньо монет. Потрібно <b>{cost}</b>, у тебе <b>{balance} 🪙</b>.',
    xpShopOwned: 'ℹ️ У тебе вже є цей товар.',
    xpShopInventory:
      '🎒 <b>Моя колекція</b>\n\n💡 Підказок у тестах: <b>{hints}</b>\n🃏 Карток: <b>{cards}</b>\n✨ Бейдж профілю: {badge}\n🎨 Стікер-пак: {stickers}',
    xpShopCardAdded: '🃏 Нова картка: <b>{title}</b> ({rarity})',
    xpShopPackCards: '🃏 З набору отримано:\n{cards}',
    xpShopEmojiEquipped: '✨ Бейдж профілю активовано: {badge}',
    xpShopStickerUnlocked: '🎨 Фірмові стікери розблоковано! Відкрий «Моя колекція» → «Надіслати стікер».',
    quizAnswerCorrect: '✅ <b>Правильно!</b>',
    quizAnswerWrong: '❌ Неправильно. Правильна відповідь: <b>{answer}</b>',
    quizFinished: '🏁 <b>Тест завершено!</b>',
    quizStopped: '⏹ <b>Тест зупинено</b>',
    quizCancelled: 'Створення тесту скасовано.',
    premiumRequired: '⭐ <b>Premium-функція</b>\n\nАналіз фото та голосових повідомлень тимчасово недоступний. Спробуй пізніше.\nТвій ID: натисни /premium',
    premiumInfo: '⭐ <b>SchoolMate Premium</b>\n\nСтатус: <b>{status}</b>\nТвій Telegram ID: <code>{userId}</code>\n\nPremium доступний <b>для всіх</b> і відкриває:\n• 🖼️ розбір фото (задачі, графіки, тексти підручника, пошук помилок)\n• 🎤 відповіді на голосові повідомлення\n• 🎬 відео пояснення\n• 🔊 озвучку відповідей для іноземних мов (опційно)',
    premiumPhotoAnalyzing: '🖼️ Аналізую зображення через Gemini Vision...',
    premiumVoiceAnalyzing: '🎤 Розпізнаю голосове повідомлення...',
    premiumVideoAnalyzing: '🎬 Аналізую відео через Gemini Vision...',
    premiumMediaError: '❌ Не вдалося обробити медіафайл. Спробуй чіткіше фото або коротший голосовий запис пізніше.',
    premiumMediaTooLarge: '❌ Файл занадто великий для обробки. Надішли менше фото або коротше голосове.',
    adminAccessDenied: '⚠️ Команда доступна лише адміністраторам.',
    adminHelp: '⭐ <b>Адмін-панель SchoolMate</b>\n\nКоманди адміністратора:\n' +
      '/admin — відкриває меню адміністратора\n' +
      '/user &lt;user_id|username&gt; — переглянути картку користувача\n' +
      '/give_xp &lt;user_id&gt; [amount] — додати XP\n' +
      '/take_xp &lt;user_id&gt; [amount] — списати XP\n' +
      '/set_premium &lt;user_id&gt; &lt;days&gt; — дати / продовжити Premium\n' +
      '/ban &lt;user_id&gt; [reason] — заблокувати користувача\n' +
      '/unban &lt;user_id&gt; — розблокувати користувача\n' +
      '/stats — системна статистика\n' +
      '/chat_mute &lt;user_id&gt; [хв] — мут у глобальному чаті\n' +
      '/chat_unmute &lt;user_id&gt; — зняти мут\n' +
      '/chat_delete &lt;msg_id&gt; — видалити повідомлення чату\n' +
      '/private_chat_sessions — активні приватні діалоги\n' +
      '/private_chat_ban &lt;user_id&gt; — блок у приватному чаті\n' +
      '/private_chat_unban &lt;user_id&gt; — зняти блок\n' +
      '/private_chat_report [id] — скарги та лог переписки\n' +
      '/set_level &lt;user_id&gt; &lt;level&gt; — встановити рівень користувача\n' +
      '/ranks — таблиця рангів та порогів XP\n' +
      '/set_rank &lt;level&gt; &lt;min_xp&gt; [title] — змінити поріг XP для рівня',
    adminUserNotFound: '❌ Користувача не знайдено. Перевір ID або username.',
    adminInvalidArgs: '❌ Невірні аргументи. Перевір формат команди та спробуй знову.',
    adminActionSuccess: '✅ Операцію виконано успішно.',
    adminActionFailed: '❌ Не вдалося виконати дію. Перевір аргументи.',
    adminBannedNotification: '⛔ Ваш доступ тимчасово заблоковано. Зверніться до адміністратора.',
    duelSearching: '⚔️ <b>Дуель знань</b>\n\n🔍 Шукаю суперника в черзі…\n\nЗачекай або скасуй пошук.',
    duelMenu: '⚔️ <b>Дуель знань</b>\n\nТвій Telegram ID: <code>{userId}</code>\n(скинь його другу, щоб він міг запросити тебе)\n\nОбери спосіб гри:',
    duelAskFriendId: '👥 <b>Запросити друга</b>\n\nВведи <b>Telegram ID</b> друга (число).\nДруг може дізнатись свій ID у меню дуелі або через /premium / /duel.\n\n<i>Скасувати: «⬅️ Повернутися в меню»</i>',
    duelAskJoinCode: '🔑 <b>Приєднатися за кодом</b>\n\nВведи код запрошення від друга (наприклад <code>A1B2C3</code>).',
    duelFriendIdInvalid: '❌ Невірний ID. Введи лише цифри Telegram ID (5–15 символів).',
    duelFriendIdSelf: '❌ Не можна грати сам із собою 😄',
    duelFriendBusy: '⏳ Цей гравець зараз уже в дуелі. Спробуй пізніше.',
    duelFriendNotRegistered: 'ℹ️ Друг ще не запускав бота або не завершив реєстрацію.\nНадішли йому <b>код запрошення</b> — він зможе приєднатися через «Приєднатися за кодом».',
    duelInviteCreated: '✅ Запрошення створено!\n\nДруг ID: <code>{friendId}</code>\nКод: <code>{code}</code>\n\nДруг може натиснути «Прийняти» у повідомленні або ввести код у меню дуелі.\nКод діє 15 хвилин.',
    duelInviteReceived: '⚔️ <b>{name}</b> (ID <code>{userId}</code>) запрошує тебе на дуель знань!\n\nКод: <code>{code}</code>\nПрийми запрошення або відхили.',
    duelInviteNotifyFailed: '⚠️ Не вдалося надіслати повідомлення другу напряму. Передай йому код запрошення вручну.',
    duelInviteNotFound: '❌ Запрошення не знайдено або вже неактивне.',
    duelInviteExpired: '⏱️ Термін запрошення минув. Попроси друга створити нове.',
    duelInviteWrongUser: '❌ Це запрошення адресоване іншому гравцю.',
    duelInviteDeclinedSelf: 'Ти відхилив(ла) запрошення на дуель.',
    duelInviteDeclinedHost: '😔 {name} відхилив(ла) твоє запрошення на дуель.',
    duelInviteCancelled: '❌ Запрошення скасовано.',
    duelSearchingHint: '🔍 Йде пошук суперника. Натисни «Скасувати пошук» або зачекай.',
    duelInvitePendingHint: '⏳ Чекаємо, поки друг прийме запрошення. Можеш скасувати його кнопкою під повідомленням.',
    duelNoOpponent: '⏱️ Суперника не знайдено понад 1 хвилину.\n\nМожеш зіграти з <b>ШІ</b> або скасувати пошук.',
    duelSearchCancelled: '❌ Пошук суперника скасовано.',
    duelNotSearching: 'Ти зараз не в черзі пошуку.',
    duelMatched: '⚔️ <b>Суперника знайдено!</b>\nСуперник: <b>{opponent}</b>\n\nГотуємо 5 запитань…',
    duelGenerating: '🧠 Генерую запитання для дуелі…',
    duelAnswerCorrect: '✅ Правильно! <b>+{points}</b> балів',
    duelAnswerWrong: '❌ Неправильно.',
    duelTimeout: '⏱️ Час вийшов! За це питання — 0 балів.',
    duelWin: '🏆 <b>Ви перемогли!</b>',
    duelLose: '😔 <b>Ви програли!</b>',
    duelDraw: '🤝 <b>Нічия!</b>',
    myProgress: 'Твій прогрес:\n\n🏅 Досвід (XP): 0\n🔥 Поточний стрік: 0\n\n(Отримуй щоденні бонуси за активність)',
    profile: '👤 Твій профіль буде показано після натискання кнопки «Мій профіль».',
    rewardClaimedSuccess: '🎁 Нагорода нарахована! Дивись результат у повідомленні.',
    rewardAlreadyClaimed: '⏳ Ти вже забрав свою нагороду сьогодні! Повертайся завтра ⏳',
    rewardLocked: '🎁 Кнопка активна раз на 24 години. Спробуй знову завтра.',
    privateChatMenu: '💬 <b>Приватний чат</b>\n\nОбери, як знайти співрозмовника:\n• випадковий пошук\n• за Telegram ID\n\nЗавершити діалог: /endchat або кнопка «🛑 Завершити чат»',
    privateChatSearching: '🔍 <b>Шукаю співрозмовника…</b>\n\nЗачекай або натисни «❌ Скасувати пошук».',
    privateChatSearchingHint: '🔍 Пошук триває. Скасувати — «❌ Скасувати пошук» або /endchat',
    privateChatNoMatch: '⏱️ Суперника не знайдено. Спробуй пізніше або введи ID співрозмовника через /chat',
    privateChatSearchCancelled: '❌ Пошук скасовано.',
    privateChatAskId: '🆔 <b>Написати за ID</b>\n\nВведи Telegram ID співрозмовника (лише цифри).\n\n<i>Скасувати: «⬅️ Повернутися в меню»</i>',
    privateChatInvalidId: '❌ Невірний ID. Введи лише цифри Telegram ID (5–15 символів).',
    privateChatSelfId: '❌ Не можна писати самому собі 😄',
    privateChatPartnerNotRegistered: 'ℹ️ Користувач ще не запускав бота або не завершив реєстрацію.',
    privateChatPartnerBusy: '⏳ Співрозмовник зараз у іншому чаті. Спробуй пізніше.',
    privateChatAlreadyInChat: '💬 Ти вже в активному приватному діалозі. Заверши його кнопкою «🛑 Завершити чат».',
    privateChatMatchedInitiator: '✅ <b>Співрозмовника знайдено!</b>\n\nНапиши щось, щоб почати переписку.',
    privateChatMatchedPartner: '💬 <b>З тобою розпочато новий приватний діалог!</b>\n\nМожеш відповідати повідомленнями боту.',
    privateChatEndedSelf: '👋 Ти завершив(ла) діалог.',
    privateChatEndedPartner: 'ℹ️ Твій співрозмовник завершив діалог.',
    privateChatPartnerLeft: '⚠️ Співрозмовник покинув чат (або заблокував бота).',
    privateChatNotInChat: 'ℹ️ Ти не в приватному чаті. Почати: /chat',
    privateChatReportSent: '✅ Скаргу надіслано модераторам. Дякуємо!',
    privateChatBlocked: '⛔ Твій доступ до приватного чату обмежено адміністратором.',
    privateChatPartnerBlocked: '⛔ Неможливо почати діалог — один із учасників заблокований у приватному чаті.',
    privateChatRelayFailed: '❌ Не вдалося доставити повідомлення співрозмовнику.',
    privateChatStickersDisabled: '🚫 Стікери вимкнено в налаштуваннях приватного чату.',
    privateChatVoiceDisabled: '🚫 Голосові та кружечки вимкнено в налаштуваннях приватного чату.',
    privateChatAnimationsDisabled: '🚫 GIF-анімації вимкнено в налаштуваннях приватного чату.',
    privateChatAnimationTooLarge: '❌ Файл занадто великий для швидкої доставки (макс. <b>{maxMb} МБ</b>). Надішли коротший GIF або стікер.',
    privateChatMediaRateLimit: '⏳ Зачекай <b>{seconds} с</b> перед наступним GIF, стікером або кружечком.',
    privateChatSearchingAnimationCaption: '🔍 Шукаємо вільного співрозмовника…',
    privateChatMatchedAnimationCaption: '✅ Співрозмовника знайдено!',
    help: 'Довідка по кнопкам:\n\n📚 <b>Пояснити тему</b> - отримай пояснення будь-якої теми\n📄 <b>Шпаргалка</b> - AI зробить шпаргалку за предметом і темою (500 XP)\n\n🧠 <b>Створити тест</b> - AI згенерує тест за темою/матеріалом і дасть пройти його в боті\n⚔️ <b>Дуель знань</b> - випадковий суперник, друг по ID/коду або ШІ (5 питань, 20 с)\n⭐ <b>Premium</b> - фото, відео та голосові запити через Gemini\n🎁 <b>Забрати нагороду</b> - отримай щоденний бонус за активність\n🎡 <b>Щоденне колесо</b> - 1 безкоштовний оберт на день (монети, заморозка або нічого)\n📈 <b>Мій прогрес</b> - XP/рівень, монети та стрік\n📊 <b>Статистика</b> - скільки тем, тестів і повідомлень\n👤 <b>Мій профіль</b> - твої дані та звернення до AI\n👥 <b>Запросити друга</b> - реферальне посилання та бонуси XP\n📝 <b>Додати КР</b> - заплануй контрольну роботу\n📅 <b>Мої КР</b> - переглянь майбутні контрольні\n🌐 <b>Глобальний чат</b> - спілкуйся з усіма онлайн-користувачами\n💬 <b>Приватний чат</b> - анонімна переписка 1-на-1 через бота (/chat)\n🎮 <b>Перерва</b> - ігри та чати. 1–3 клас: колесо, колекція, квести, дуелі. 4–11 клас: увесь розділ після першого тесту\n🎯 <b>Раунд удачі</b> - раунд на фішки (монети); навчальний XP не змінюється\n🃏 <b>Картковий клуб</b> - карткова гра на фішки (монети); XP не змінюється\n💬 <b>Підтримка / Запитання</b> - ШІ-помічник, який знає як працює бот\n⚙️ <b>Допомога</b> - натисни ще раз для деталей',
    supportStart: '💬 <b>ШІ-підтримка SchoolMate</b>\n\nЗадай питання про роботу бота — кнопки, функції, Premium, дуелі, тести тощо.\nМожеш також надіслати <b>скріншот</b> проблеми.\n\n<i>Скасувати: «❌ Скасувати звернення»</i>',
    supportCancelled: '❌ Чат з підтримкою завершено.',
    supportThinking: '🤔 Думаю над відповіддю...',
    supportTextTooShort: 'Напиши питання детальніше (мінімум 2 символи) або надішли скріншот.',
    supportAiError: '❌ ШІ-підтримка тимчасово недоступна. Спробуй пізніше або натисни «⚙️ Допомога».',
    globalChatReportHint: '🚩 Щоб поскаржитись, надішли:\n<code>/report m_abc123</code>\n(скопіюй ID з повідомлення, наприклад <code>#m_...</code>)',
    globalChatReportSent: '✅ Скаргу надіслано модераторам. Дякуємо!',
    globalChatEditPrompt:
      '✏️ У полі вводу підказка з текстом — зміни його і надішли відповідь.\n\n<i>«❌ Скасувати редагування» або «⬅️ Вийти з чату»</i>',
    globalChatEditHint:
      '✏️ <b>Редагування</b>\n\nНатисни «Редагувати» під своїм повідомленням або:\n<code>/edit m_abc123 новий текст</code>',
    globalChatEditSuccess: '✅ Повідомлення оновлено — новий текст бачать усі учасники.',
    globalChatEditFailed: '❌ Не вдалося відредагувати повідомлення.',
    globalChatTextOnly: 'У глобальному чаті можна надсилати лише текст та емодзі.',
    rouletteAskCustomBet: '✏️ Введи кількість фішок на цей раунд (ціле число).\n\n<i>Скасувати: «⬅️ Вийти з раунду»</i>',
    pokerAskCustomBet: '✏️ Введи кількість фішок на раунд у Картковому клубі (ціле число).\n\n<i>Скасувати: «⬅️ Вийти з Карткового клубу»</i>',
    dailySpinAlreadyUsed: '⏳ Ти вже крутив(ла) щоденне колесо сьогодні!\n\nПовертайся завтра за новим шансом 🎡',
    helpQuest: '\n🏆 <b>Квести</b> - довгострокові завдання та великі бонуси',
    error: 'Вибачте, сталася помилка. Спробуйте ще раз.',
    punishmentSoft: '💤 Ой! Ти довго не заходив(ла), тому твій вогник активності згас. Стрік скинуто до 0. Повертайся до навчання щодня! 🔥',
    punishmentHard: '😢 О ні! Твій вогник активності згас, і ти втратив(ла) <b>{xp} XP</b> через лінощі. Залишилось XP: <b>{remaining}</b>. Повертайся до навчання! 😢',
    punishmentFreezeUsed: '🧊 Твоя <b>Заморозка стріку</b> спрацювала! Стрік і XP залишились без змін. Наступного разу бережи прогрес сам(а)!',
    progressStatusActive: '🔥 Статус: <b>Вогонь горить</b> — так тримати!',
    progressStatusRisk: '⚠️ Статус: <b>Є ризик втрати прогресу</b> — зайди сьогодні!',
    progressStatusCold: '💤 Статус: <b>Вогонь згас</b> — віднови стрік активності!',
    progressHasFreeze: '🧊 Заморозка стріку: <b>є в інвентарі</b>',
    progressNoFreeze: '🧊 Заморозка стріку: <b>немає</b> (купи за {cost} XP)',
    freezePurchased: '🧊 Ти купив(ла) <b>Заморозку стріку</b> за {cost} XP! Вона один раз захистить тебе від штрафу за пропуск.',
    freezeAlreadyOwned: 'У тебе вже є Заморозка стріку в інвентарі.',
    freezeNotEnoughXp: 'Недостатньо XP. Заморозка коштує {cost} XP.',
    examListTitle: '📅 <b>Мої майбутні контрольні</b>',
    examListEmpty: '📅 У тебе поки немає запланованих КР.\n\nНатисни «📝 Додати КР» або /add_exam',
    examListHint: 'Натисни кнопку, щоб редагувати назву, дату або видалити КР.',
    examAskDate: '📅 Введи дату та час КР у форматі <b>ДД.ММ.РРРР ЧЧ:ММ</b>\n\nПриклад: <code>25.07.2026 10:00</code>\n🌍 Часовий пояс: <b>{timezone}</b>',
    examDateInvalid: '❌ Невірний формат. Введи дату так: <b>ДД.ММ.РРРР ЧЧ:ММ</b>\nПриклад: 25.07.2026 10:00',
    examDatePast: '❌ Ця дата вже минула. Обери майбутню дату.',
    examTitleTooShort: 'Назва занадто коротка. Введи мінімум 2 символи.',
    examCreated: '✅ КР <b>«{title}»</b> додано!\n📅 Дата: <b>{date}</b>\n\nЯ нагадаю за 2 дні, за 1 день і за 2 години до КР.',
    examUpdated: '✅ Назву КР оновлено: <b>{title}</b>',
    examDateUpdated: '✅ Дату КР оновлено: <b>{date}</b>',
    examDeleted: '🗑 КР видалено.',
    examDeletedShort: 'Видалено',
    examDeleteConfirm: '🗑 Видалити КР <b>«{title}»</b>?',
    examEditTitle: '✏️ Введи нову назву для КР <b>«{title}»</b>:',
    examNotFound: 'КР не знайдено.',
    examReminder2d: '⏰ <b>Нагадування:</b> через 2 дні у тебе контрольна з теми «<b>{title}</b>».\n📅 {date}\n\nЧас почати готуватися!',
    examReminder1d: '⏰ <b>Нагадування:</b> завтра у тебе контрольна з теми «<b>{title}</b>».\n📅 {date}\n\nЧас повторити матеріал!',
    examReminder2h: '🍀 Контрольна з теми «<b>{title}</b>» вже за 2 години!\n📅 {date}\n\nУдачі!',
    referralInvalid: '❌ Реферальний код не знайдено. Спробуй ще раз або пропусти цей крок.',
    referralApplied: '✅ Реферальний код застосовано! Після завершення реєстрації ти отримаєш бонусні XP.',
    referralSelf: '❌ Не можна використати власний реферальний код.',
    referralRewardReferrer: '👥 <b>Новий реферал!</b>\n\nТвій друг завершив реєстрацію. Ти отримав(ла) <b>+{amount} XP</b>!',
    referralRewardReferee: '🎉 <b>Реферальний бонус!</b>\n\nТи отримав(ла) <b>+{amount} XP</b> за реєстрацію за запрошенням друга!',
  },
};
