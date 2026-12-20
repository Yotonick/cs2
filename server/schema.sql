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
  result TEXT                      -- JSON { rounds, totals, winner, pot }
);
CREATE INDEX IF NOT EXISTS battles_status ON battles (status, created DESC);
