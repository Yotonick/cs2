# Сервер cs2-sim (Cloudflare)

Общие для всех игроков вещи: профили, лидерборды, живая лента дропов, батлы. Баланс и инвентарь пока у игрока (облако Telegram, см. `TELEGRAM.md`).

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
| POST | `/api/profile` | публичная статистика игрока (ранг, стоимость инвентаря, лучший дроп, ножи, витрина 5 скинов) |
| GET | `/api/top?by=inv\|best\|knives\|battles` | топ-50 и моё место |
| GET | `/api/user/<id>` | карточка игрока |
| POST | `/api/drop` | дроп в общую ленту (от «Засекреченного»; хранится 500 последних) |
| GET | `/api/feed` | последние 30 настоящих дропов |
| GET/POST | `/api/battles` | список комнат / создать комнату |
| GET | `/api/battles/<id>` | комната |
| POST | `/api/battles/<id>/join\|bots\|leave` | войти / добавить ботов (только создатель) / выйти (создатель — отменить) |

## Батлы

Когда комната заполняется, сервер сам разыгрывает все раунды (`src/core/battle.js`, тот же код дропа и цен, что в игре), ставит `startAt = сейчас + 3 с` и отдаёт результат. Клиенты показывают раунды по часам от `startAt`, поэтому у всех игроков анимация идёт одинаково. Одновременный вход двух игроков в последнее место защищён: запись проходит, только если список игроков не изменился (второй получит 409).

Деньги: вход списывается у игрока сразу (`state.battles[id]`), победитель получает все предметы всех игроков. Если комната отменена, игрок вышел или прошло 30 минут без старта — деньги возвращаются (`reconcileBattles()` при запуске игры).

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
