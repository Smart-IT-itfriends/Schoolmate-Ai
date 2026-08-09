# Telegram Bot API — дослідження анімацій (Spike)

## Порівняння форматів

| Формат | Застосування | Плюси | Мінуси |
|--------|--------------|-------|--------|
| **GIF / MP4 (`Animation`)** | Системні GIF, ретрансляція в приватному чаті | Універсально; `file_id` кешується | 1–5 МБ, повільніше на слабкому інтернеті |
| **TGS-стікери (Lottie)** | Компактні UI-реакції | ~20–50 KB, 60 fps | Потрібен sticker pack / `file_id` існуючого стікера |
| **Animated emoji у тексті** | Картки профілю | Естетично | Обмеження Bot API / Premium |
| **Video note** | «Кружечки» у чаті | Як у месенджерах | Окремий метод `sendVideoNote` |

## Рішення для SchoolMate

1. **Системні анімації** — GIF/MP4 через `sendAnimation`, `file_id` у `data/animation_assets.json` (0 KB повторних upload).
2. **Приватний чат** — типізована ретranslяція (`sendAnimation`, `sendSticker`, `sendVideoNote`, …) + fallback `copyMessage`.
3. **Rate limit** — GIF/стікери/кружечки не частіше ніж раз на 3 с (конфіг).
4. **Розмір** — користувацькі анімації до 3 МБ (рекомендація Telegram до 50 МБ).
5. **UX** — `sendChatAction` (`upload_video`, `choose_sticker`) перед важким медіа.

## Налаштування

- `config.animations` — URL/шляхи та ліміти.
- Після першого успішного надсилання `file_id` зберігається автоматично.
- Опційно: `ANIMATION_WARMUP_CHAT_ID` — chat id для прогріву кешу при старті бота.
