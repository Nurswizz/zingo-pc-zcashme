# Архитектура (наши изменения)

База: Zingo PC (Electron + React + нативный модуль на zingolib, см. README).

- Главный процесс (`public/`): `zcashMeLookup.js` ходит в Zcash.me, обработчик `zns:reverse` в `electron.js` ищет имена по адресу через `zcashname-sdk`. Сеть доступна только здесь.
- `public/preload.js`: список разрешённых каналов.
- Интерфейс (`src/`): `utils/zcashMe.ts` (профиль и доверие к нему), `utils/useNameProfiles.ts` (согласие пользователя).

Внешние сервисы: `zcash.me/api/lookup` (публичный, без ключа) и индексатор ZNS. Оба видят, о ком спрашивают, поэтому функция выключена по умолчанию.
