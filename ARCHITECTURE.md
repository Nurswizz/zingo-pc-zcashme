# Архитектура (наши изменения)

База: Zingo PC (Electron + React + нативный модуль на zingolib, см. README).

- Главный процесс (`public/`): `zcashMeLookup.js` ходит в Zcash.me, обработчик `zns:reverse` в `electron.js` ищет имена по адресу через `zcashname-sdk`. Сеть доступна только здесь.
- `public/preload.js`: список разрешённых каналов.
- Интерфейс (`src/`): `utils/zcashMe.ts` (профиль и доверие к нему), `utils/reverseNames.ts` (имена ZNS по адресу для истории, сообщений и главного экрана, с обратной проверкой и кешем), `utils/useNameProfiles.ts` (согласие пользователя), `components/send/components/RecipientProfile.tsx` (карточка получателя), `components/send/useFoundName.ts` (имя по вставленному адресу).
- Проверка по данным кошелька, без сети: `components/send/recipientHistory.ts` (похожий адрес, прошлые платежи) и `components/send/components/RecipientCheck.tsx`.

Внешние сервисы: `zcash.me/api/lookup` (публичный, без ключа) и индексатор ZNS. Оба видят, о ком спрашивают, поэтому функция выключена по умолчанию. Запросы идут напрямую, не через Nym: в нативном модуле нет общей HTTP-функции.
