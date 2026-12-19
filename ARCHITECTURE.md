# Архитектура (наши изменения)

База: Zingo PC (Electron + React + нативный модуль на zingolib, см. README).

- Главный процесс (`public/`): `zcashMeLookup.js` ходит в Zcash.me, `znsLookup.js` ищет в ZNS адрес по имени и имена по адресу через `zcashname-sdk`. Оба выходят в сеть только через `nameFetch.js`: при включённом Nym через него или никак, при выключенном напрямую.
- Нативный модуль (`native/`): `mixnet_fetch` отправляет один HTTPS-запрос через Nym. Нужен форк ZingoLib с `NetworkAccess::request`.
- `public/preload.js`: список разрешённых каналов.
- Интерфейс (`src/`): `utils/zcashMe.ts` (профиль и доверие к нему), `utils/reverseNames.ts` (имена ZNS по адресу для истории, сообщений и главного экрана, с обратной проверкой и кешем), `utils/useNameProfiles.ts` (согласие пользователя), `components/send/components/RecipientProfile.tsx` (карточка получателя; если в профиле другой адрес, `SendConfirmModal.tsx` не даёт отправить без галочки), `components/send/useFoundName.ts` (имя по вставленному адресу).
- Регистрация имени: `utils/znsClaim.ts` (цены, memo, встроенный адрес оплаты и сверка с реестром через `zns:treasury`) и `components/receive/components/ClaimNameModal.tsx`. Окно только заполняет экран отправки, сам платёж идёт обычным путём.
- Петиции: `utils/petitions.ts` (формат memo и подсчёт подписей из истории кошелька, без своего хранилища) и `components/petitions/`. Код уходит на адрес имени, подпись это возврат кода. Отправка идёт через обычный экран.
- Похожие буквы в имени: `utils/lookAlikes.ts` находит чужие и невидимые символы, `NameResult.tsx` показывает предупреждение и не ищет такое имя.
- Адрес для ответа: галочка в `ToAddrBox.tsx` пишет `memoReplyTo` строкой `REPLY_TO_MARKER` из `components/history/transferText.ts`, её же читает история. Для memo, которые начинаются с `ZNS:`, она выключена.
- Проверка имён в контактах: `components/addressBook/components/NameCheckModal.tsx` спрашивает имена заново через `resolveAgain` из `components/send/recheckZnsContacts.ts`. Новый адрес сохраняется только по нажатию для каждого контакта.
- Проверка по данным кошелька, без сети: `components/send/recipientHistory.ts` (похожий адрес, прошлые платежи) и `components/send/components/RecipientCheck.tsx`.
- Проверка контакта кодом: `utils/contactCheck.ts`, код читается из истории отправок, отметка привязана к адресу контакта.
- Журнал запросов: пишется внутри `nameFetch.js`, только в памяти, показан в настройках.

Внешние сервисы: `zcash.me/api/lookup` (публичный, без ключа) и индексатор ZNS. Оба видят, о ком спрашивают, поэтому функция выключена по умолчанию. IP-адрес они видят, только если пользователь выключил Nym.

Что защищено, а что нет, и чем это проверено: `docs/THREAT_MODEL.md`.

Демо-сборки: `scripts/demo-package.sh` с `scripts/demo-config.js`, вход `public/demoMain.js` (своя папка кошелька). Все системы собирает `.github/workflows/demo.yml`, он же открывает каждую сборку, ищет имя через Nym (`scripts/demo-check.mjs`) и кладёт файлы в черновик релиза.
