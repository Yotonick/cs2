# Сервер cs2-sim (Cloudflare)

Баланс и инвентарь игроков, все игровые действия, профили, лидерборды, живая лента, батлы, подарки и обмен. В Telegram игра всегда онлайн; в браузере вне Telegram — гостевая игра с локальным сохранением.

## Как устроено состояние игрока

- Таблица `states`: JSON состояния игрока (тот же формат, что сохранение в игре, `store.js`) + `rev` + `tok`.
- Любое действие (`POST /api/act {fn, args}`) выполняется **тем же кодом, что в игре** — `src/state/actions.js`: воркер подставляет состояние из базы (`useState`), вызывает действие и сохраняет. Клиент (`src/state/api.js`) получает новое состояние и кладёт его в store. Подкрутить баланс на клиенте бессмысленно: следующий ответ сервера его перезапишет.
- Сохранение условное: `UPDATE … WHERE rev = <прочитанный>`. Всё, что затрагивает других (батлы, подарки, обмен, лента), пишется в той же транзакции D1 с условием «наш токен записи на месте» — если сохранение не прошло, остальное тоже не запишется.
- Другим игрокам вещи и деньги идут через `inbox` (подарки, обмен, итоги батлов, возвраты). Получатель забирает почту при следующем запросе; итоги батла — только после конца анимации (`avail_at`).
- Поля состояния с `_` (точка краша, время кликера) клиенту не отдаются.
- Первый онлайн-вход: `POST /api/state/import` заводит новое сохранение. С телефона берутся только настройки (звук, вибрация…), баланс и предметы сервер от клиента не принимает.

- **Адрес:** https://cs2-sim.yotonick.workers.dev (`SERVER_URL` в `src/config.js`)
- **Worker:** `cs2-sim`, код в `server/` (`entry.js` → `worker.js`, проверка подписи в `auth.js`)
- **База:** D1 `cs2-sim`, binding `DB`, схема `server/schema.sql` (всё через `IF NOT EXISTS`, можно применять повторно)
- **Секрет:** `BOT_TOKEN` — токен бота @cs2casesimbot. Задаётся только в панели Cloudflare: Workers → cs2-sim → Settings → Variables and Secrets → Add → Secret. В репозиторий и в чат не класть. `GET /api/health` показывает `configured: true`, когда он есть.

## Как сервер узнаёт игрока

Клиент шлёт заголовок `Authorization: tma <initData>` (подписанные данные запуска Mini App). Сервер проверяет подпись по алгоритму Telegram: `secret = HMAC_SHA256("WebAppData", BOT_TOKEN)`, `hash = HMAC_SHA256(secret, отсортированные строки k=v)`; данные старше 7 дней не принимаются. Вне Telegram онлайн-разделы показывают «Открыть в Telegram».

## Адреса

| Метод | Путь | Что делает |
|---|---|---|
| GET | `/api/health` | жив ли сервер, есть ли токен |
| GET | `/api/me` | кто я |
| GET | `/api/state?rev=` | своё состояние (+ забрать почту); если `rev` не изменился — без состояния |
| POST | `/api/state/import` | завести новое сохранение `{ settings }` (только если его ещё нет) |
| POST | `/api/bot/check` | может ли бот писать игроку → `{ bot, result }`; есть доступ — один раз бонус |
| POST | `/api/act` | игровое действие `{ fn, args }` (список — `ACTS` в `worker.js`) → `{ result, state, rev, events, notices }` |
| GET | `/api/users?q=` | поиск игрока по @нику или имени |
| GET | `/api/user/<id>/inv` | предметы игрока, которые можно выменять (без замка) |
| POST | `/api/gift` | подарок `{ to, uids, money }` |
| GET/POST | `/api/trades` | мои обмены / предложить `{ to, give: { uids, money }, want: { uids, money } }` |
| POST | `/api/trades/<id>/accept\|cancel` | принять (получатель) / отменить или отклонить |
| GET | `/api/top?by=inv\|best\|knives\|battles` | топ-50 и моё место (вместе с ботами из `core/bots.js`; у ботов id < 0) |
| GET | `/api/user/<id>` | карточка игрока |
| POST | `/api/promo` | активировать промокод (из таблицы `promos` или `config.js → PROMO`) |
| GET/POST | `/api/promos`, DELETE `/api/promos/<hash>` | свои промокоды владельца; только для Telegram id из переменной `OWNER_ID` (plain_text в настройках воркера) |
| GET | `/api/admin/stats` | админка владельца: игроки, онлайн, деньги, батлы и обмены за сутки |
| GET | `/api/admin/users?q=`, `/api/admin/user/<id>` | поиск игроков (ник, имя, @username, id) и карточка с балансом и косметикой |
| POST | `/api/admin/user/<id>` | `{ act: money\|item\|take\|case\|grant\|revoke\|tag\|untag\|nick\|ban\|unban\|msg, comment }` — выдать деньги, рамку/цвет/значок, тег, сменить ник, бан, написать. Игроку уходит сообщение от бота (`sendMessage` с BOT_TOKEN) и карточка в игре через inbox (kind `admin`). Только владелец |
| GET/POST | `/api/admin/live` | ивенты: список; `{ act: start, kind: xp\|sale\|luck, x, case, minutes }` или `{ act: stop, id }` |
| POST | `/api/admin/broadcast` | рассылка порциями: `{ group: all\|new\|sleep\|top, text, at, after }` → `{ next, n, bot }`; `dry: true` — только посчитать |
| GET | `/api/admin/econ?days=`, `/api/admin/losers`, `/api/admin/user/<id>/full` | экономика, кто сколько слил, инвентарь и история игрока |
| GET | `/api/feed` | последние 30 настоящих дропов и `online` (заходили за 5 минут + боты) |
| GET/POST | `/api/battles` | список комнат / создать комнату |
| GET | `/api/battles/<id>` | комната |
| POST | `/api/battles/<id>/join\|bots\|leave` | войти / добавить ботов (только создатель) / выйти (создатель — отменить) |
| GET | `/api/battles/history`, `/api/battles/rating` | мои сыгранные батлы (после конца анимации) и мой рейтинг |
| GET | `/api/battles/<id>/live?after=` | новые эмоции и id комнаты реванша |
| POST | `/api/battles/<id>/emote`, `/api/battles/<id>/rematch` | эмоция из списка; открыть реванш или попасть в уже открытый |

## Батлы

Когда комната заполняется, сервер сам разыгрывает все раунды (`src/core/battle.js`, тот же код дропа и цен, что в игре), ставит `startAt = сейчас + 3 с` и отдаёт результат. Клиенты показывают раунды по часам от `startAt`, поэтому у всех игроков анимация идёт одинаково. Одновременный вход двух игроков в последнее место защищён: запись проходит, только если список игроков не изменился (второй получит 409).

Деньги: вход списывает сервер в той же транзакции, что и вход в комнату. Когда комната заполнилась, каждому живому игроку уходит итог в почту (опыт, статистика, а победителю — все предметы) ко времени конца анимации. Если комната отменена, игрок вышел или прошло 30 минут без старта — возврат в почту.

## Обмен

Предлагающий сразу отдаёт свои вещи (они «лежат» в предложении). Получатель принимает — в одной транзакции у него списываются запрошенные вещи и добавляются предложенные, а запрошенные уходят почтой предлагающему. Отказ, отмена или 3 дня без ответа — вещи возвращаются почтой. Предметы с замком передать нельзя.

## Локально

```bash
cd server
echo 'BOT_TOKEN=123456:TEST' > .dev.vars                 # файл в .gitignore
npx wrangler d1 execute cs2-sim --local --file schema.sql -c wrangler.toml
npm run server:build && npx wrangler dev -c wrangler.toml --port 8787
# игра против локального сервера:
VITE_SERVER_URL=http://localhost:8787 npm run dev
```

Данные кейсов и скинов (~0.5 МБ) в сборку сервера не входят: при холодном старте воркер берёт `src/data/*.json` из ветки `main` на raw.githubusercontent.com. Так сборка весит ~25 КБ.

## Выкатка

1. `npm run server:build` → `server/dist/worker.js`.
2. Загрузить как модуль в Worker `cs2-sim` с binding D1 `DB` (через `wrangler deploy` с настоящим `database_id` или через API Cloudflare: `PUT /accounts/<id>/workers/scripts/cs2-sim`, multipart, `main_module: worker.js`, `compatibility_date: 2025-09-01`).
3. Новые таблицы/индексы — дописать в `schema.sql` и применить к D1 (`wrangler d1 execute cs2-sim --remote --file schema.sql` или через API `/d1/database/<id>/query`).
4. Проверить `GET /api/health`.

Сервер выкатывать **до** мержа в `main`: сайт обновляется сам, и новая игра со старым сервером ломается. Что реально стоит на сервере, видно по контрольной сумме кода (21.12.2026 оказалось, что PR #21 не был выкачен).

## Этап 9 (косметика и админка): миграция базы

Один раз для уже созданной базы (в новой колонки уже есть в `schema.sql`):
```sql
ALTER TABLE users ADD COLUMN nick TEXT NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN look TEXT NOT NULL DEFAULT '{}';
ALTER TABLE users ADD COLUMN banned INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN bot INTEGER NOT NULL DEFAULT 0;
```
Имя игрока для других = ник из игры (`users.nick`) или имя в Telegram. `look` — что надето (рамка, цвет ника, значок, тег), пишется при каждом сохранении. Владельцу (`OWNER_ID`) сервер сам выдаёт тег DEV и рамку «Разработчик».

## Данные предметов

Сервер не вшивает `src/data/*.json`, а скачивает их с GitHub при старте из коммита, хэш которого записан в `server/entry.js` → `DATA`. Если `npm run data` что-то поменял: закоммить и запушь данные, впиши новый хэш, пересобери и выкати сервер.

## Расписание (этап 12)

Напоминания: cron `*/5 15 * * *` (18:00–18:55 по Москве), задан через API: `PUT /accounts/<id>/workers/scripts/cs2-sim/schedules`, выкатка кода его не трогает. Каждый запуск берёт до `NOTIFY.batch` игроков. Если писать некому, данные игры не загружаются. Таблица `pings` — кому и когда уже написали. Для проверок адрес Telegram подменяется переменной `TG_API`.
