-- База D1 сервера cs2-sim. Применяется целиком при выкатке (всё через IF NOT EXISTS).

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,          -- id в Telegram
  name TEXT NOT NULL,
  username TEXT NOT NULL DEFAULT '',
  photo TEXT NOT NULL DEFAULT '',
  rank INTEGER NOT NULL DEFAULT 0,
  inv_value REAL NOT NULL DEFAULT 0,
  best_price REAL NOT NULL DEFAULT 0,
  best_item TEXT,                  -- JSON экземпляра лучшего дропа
  knives INTEGER NOT NULL DEFAULT 0,
  opened INTEGER NOT NULL DEFAULT 0,
  showcase TEXT NOT NULL DEFAULT '[]', -- JSON до 5 экземпляров
  battles_won INTEGER NOT NULL DEFAULT 0,
  nick TEXT NOT NULL DEFAULT '',   -- ник из игры (пусто — имя из Telegram)
  look TEXT NOT NULL DEFAULT '{}', -- JSON надетого: { f: рамка, c: цвет, b: значок, t: { text, color } }
  banned INTEGER NOT NULL DEFAULT 0,
  elo INTEGER NOT NULL DEFAULT 1000, -- рейтинг батлов
  elo_games INTEGER NOT NULL DEFAULT 0,
  bot INTEGER NOT NULL DEFAULT 0,  -- бот может писать: 1 — да, 0 — не проверяли, -1 — не давал доступ, -2 — заблокировал
  created INTEGER NOT NULL,
  updated INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS users_inv ON users (inv_value DESC);
CREATE INDEX IF NOT EXISTS users_best ON users (best_price DESC);
CREATE INDEX IF NOT EXISTS users_knives ON users (knives DESC);

CREATE TABLE IF NOT EXISTS drops (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  item TEXT NOT NULL,              -- JSON экземпляра
  price REAL NOT NULL,
  case_id TEXT NOT NULL,
  t INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS battles (
  id TEXT PRIMARY KEY,
  creator INTEGER NOT NULL,
  cases TEXT NOT NULL,             -- JSON id кейсов
  size INTEGER NOT NULL,
  mode TEXT NOT NULL,
  cost REAL NOT NULL,              -- цена входа на одного игрока
  players TEXT NOT NULL,           -- JSON [{ id, name, photo, bot }]
  status TEXT NOT NULL,            -- open | done | closed
  created INTEGER NOT NULL,
  start_at INTEGER,
  result TEXT,                     -- JSON { rounds, totals, winner, pot, elo }
  emotes TEXT NOT NULL DEFAULT '[]', -- JSON [{ u: id игрока, e, t }]
  rematch TEXT,                    -- id комнаты реванша
  invite INTEGER                   -- личный вызов: id друга, который может войти
);
CREATE INDEX IF NOT EXISTS battles_status ON battles (status, created DESC);

-- Этап 7.1: баланс и инвентарь на сервере, подарки и обмен

CREATE TABLE IF NOT EXISTS states (
  id INTEGER PRIMARY KEY,          -- id в Telegram
  state TEXT NOT NULL,             -- JSON состояния игрока (тот же формат, что сохранение в игре)
  rev INTEGER NOT NULL,            -- версия: сохранение проходит, только если её никто не поменял
  tok TEXT NOT NULL DEFAULT '',    -- токен последней записи: по нему остальные записи той же транзакции понимают, что сохранение прошло
  updated INTEGER NOT NULL
);

-- Почта игрока: подарки, вещи из обмена, итоги батлов, возвраты. Забирается следующим запросом игрока.
CREATE TABLE IF NOT EXISTS inbox (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  kind TEXT NOT NULL,              -- refund | gift | trade | battle
  payload TEXT NOT NULL,
  avail_at INTEGER NOT NULL,       -- раньше этого времени не выдавать (итог батла — к концу анимации)
  created INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS inbox_user ON inbox (user_id, avail_at);

CREATE TABLE IF NOT EXISTS trades (
  id TEXT PRIMARY KEY,
  from_id INTEGER NOT NULL,
  to_id INTEGER NOT NULL,
  from_name TEXT NOT NULL,
  to_name TEXT NOT NULL,
  give TEXT NOT NULL,              -- JSON { items, money } — уже списано у предлагающего
  want TEXT NOT NULL,              -- JSON { uids, items, money } — что хочет получить
  status TEXT NOT NULL,            -- open | accepted | declined | cancelled | expired
  created INTEGER NOT NULL,
  updated INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS trades_to ON trades (to_id, status);
CREATE INDEX IF NOT EXISTS trades_from ON trades (from_id, status);

-- Промокоды, которые владелец создаёт в игре (профиль → промокод). Коды из config.js → PROMO работают как раньше.
CREATE TABLE IF NOT EXISTS promos (
  hash TEXT PRIMARY KEY,           -- SHA-256 кода в верхнем регистре
  code TEXT NOT NULL,
  money REAL NOT NULL,
  until INTEGER NOT NULL DEFAULT 0, -- до какого момента действует (0 — бессрочно)
  max_uses INTEGER NOT NULL DEFAULT 0, -- сколько игроков может активировать (0 — без лимита)
  uses INTEGER NOT NULL DEFAULT 0,
  created INTEGER NOT NULL,
  gift TEXT NOT NULL DEFAULT ''    -- вместо денег: { act: 'item', item } или { act: 'case', case, n } (JSON)
);

-- Этап 9: косметика и админка. Для уже созданной базы (один раз):
--   ALTER TABLE users ADD COLUMN nick TEXT NOT NULL DEFAULT '';
--   ALTER TABLE users ADD COLUMN look TEXT NOT NULL DEFAULT '{}';
--   ALTER TABLE users ADD COLUMN banned INTEGER NOT NULL DEFAULT 0;

-- Этап 10.2: ивенты и экономика (применять ДО выкатки воркера)

-- Общие настройки игры. key = 'live' — { boosts: [...] }, ивенты из админки (core/live.js)
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

-- Экономика по игровым дням. kind = 'flow': key — действие, minus/plus — сколько денег ушло у игроков и пришло.
-- kind = 'case': key — кейс, n — открыто, minus — заплачено, plus — цена выпавшего.
CREATE TABLE IF NOT EXISTS econ (
  day TEXT NOT NULL,
  kind TEXT NOT NULL,
  key TEXT NOT NULL,
  n INTEGER NOT NULL DEFAULT 0,
  minus REAL NOT NULL DEFAULT 0,
  plus REAL NOT NULL DEFAULT 0,
  PRIMARY KEY (day, kind, key)
);

-- Этап 10.4: батлы. Для уже созданной базы (один раз, ДО выкатки воркера):
--   ALTER TABLE battles ADD COLUMN emotes TEXT NOT NULL DEFAULT '[]';   -- JSON [{ u: id игрока, e, t }]
--   ALTER TABLE battles ADD COLUMN rematch TEXT;                        -- id комнаты реванша
--   ALTER TABLE users ADD COLUMN elo INTEGER NOT NULL DEFAULT 1000;
--   ALTER TABLE users ADD COLUMN elo_games INTEGER NOT NULL DEFAULT 0;

-- Этап 10.6: друзья. Строка (a, b) — «a добавил b»; есть обе строки — друзья, одна — заявка (применять ДО выкатки воркера)
CREATE TABLE IF NOT EXISTS friends (
  a INTEGER NOT NULL,
  b INTEGER NOT NULL,
  created INTEGER NOT NULL,
  PRIMARY KEY (a, b)
);
CREATE INDEX IF NOT EXISTS friends_b ON friends (b);

-- Личный вызов на батл. Для уже созданной базы (один раз, ДО выкатки воркера):
--   ALTER TABLE battles ADD COLUMN invite INTEGER;

-- Этап 12: кому и когда бот уже написал, чтобы не повторяться. Создать ДО выкатки воркера.
-- kind: friend | accept | battle | result | trade | gift (ref — от кого или какой батл), weekly (ref — неделя), sleep
CREATE TABLE IF NOT EXISTS pings (
  user_id INTEGER NOT NULL,
  kind TEXT NOT NULL,
  ref TEXT NOT NULL,
  t INTEGER NOT NULL,
  PRIMARY KEY (user_id, kind, ref)
) WITHOUT ROWID;

-- Этап 13: журнал выдач из админки и подарки в промокодах. Для уже созданной базы (один раз): ALTER TABLE promos ADD COLUMN gift TEXT NOT NULL DEFAULT '';
CREATE TABLE IF NOT EXISTS adminlog (
  nid TEXT PRIMARY KEY,            -- метка выдачи (у раздачи — <batch>-<id игрока>)
  t INTEGER NOT NULL,
  user_id INTEGER NOT NULL,        -- 0 — рассылка всем
  icon TEXT NOT NULL,
  title TEXT NOT NULL,
  comment TEXT NOT NULL DEFAULT '',
  quiet INTEGER NOT NULL DEFAULT 0, -- выдали молча
  back TEXT NOT NULL DEFAULT '',   -- обратное действие (JSON); пусто — отменить нельзя
  batch TEXT NOT NULL DEFAULT '',  -- метка раздачи нескольким игрокам
  mid INTEGER NOT NULL DEFAULT 0,  -- номер сообщения бота
  undone INTEGER NOT NULL DEFAULT 0
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS adminlog_t ON adminlog (t);
CREATE INDEX IF NOT EXISTS adminlog_batch ON adminlog (batch);
