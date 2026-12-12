-- GoDiam product database (Cloudflare D1, SQLite).
-- Public endpoints read only `products`. Specs (weights, stones) live in `product_specs`
-- and are never returned to the public. `setting_rules` and `stones` are for the ring builder.

CREATE TABLE IF NOT EXISTS products (
  id          TEXT PRIMARY KEY,                       -- catalog key, also the page URL /p/<id>/
  style       TEXT NOT NULL,                          -- style number, e.g. GRG2001
  name        TEXT NOT NULL,
  category    TEXT NOT NULL,                          -- collection tab id, e.g. engagement
  status      TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'draft', 'hidden')),
  source      TEXT NOT NULL DEFAULT 'catalog',        -- catalog | drive | portal
  metals      TEXT NOT NULL DEFAULT '[]',             -- JSON ["yellow","white",...]
  options     TEXT NOT NULL DEFAULT '[]',             -- JSON [{label, style}] e.g. carat sizes
  media       TEXT NOT NULL DEFAULT '{}',             -- JSON {metal: [{src, n, v}]}
  video       TEXT NOT NULL DEFAULT '{}',             -- JSON {metal: src}
  sort        INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS products_by_category ON products (category, status, sort);
CREATE INDEX IF NOT EXISTS products_by_style ON products (style);

-- Private: gold weight per karat (k10 ... k24, ag), gross, and stones. Never sent to the public.
CREATE TABLE IF NOT EXISTS product_specs (
  product_id  TEXT PRIMARY KEY REFERENCES products (id) ON DELETE CASCADE,
  weights     TEXT NOT NULL DEFAULT '{}',             -- JSON {k10: 6.2, k14: 6.99, ..., dw: 0.38, gross: 7.07}
  stones      TEXT NOT NULL DEFAULT '[]',             -- JSON [{type, shape, ct, count}]
  notes       TEXT,
  updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Ring builder: which centre stones a setting accepts.
CREATE TABLE IF NOT EXISTS setting_rules (
  product_id  TEXT PRIMARY KEY REFERENCES products (id) ON DELETE CASCADE,
  shapes      TEXT NOT NULL DEFAULT '[]',             -- JSON ["round","oval",...]
  min_ct      REAL,
  max_ct      REAL,
  band_mm     REAL,
  updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Loose stones for the ring builder (Godiam stock first, supplier feeds later).
CREATE TABLE IF NOT EXISTS stones (
  id           TEXT PRIMARY KEY,
  kind         TEXT NOT NULL CHECK (kind IN ('natural', 'lab', 'moissanite', 'gemstone')),
  shape        TEXT NOT NULL,
  carat        REAL NOT NULL,
  color        TEXT,
  clarity      TEXT,
  cut          TEXT,
  measurements TEXT,
  cert_lab     TEXT,
  cert_no      TEXT,
  cert_url     TEXT,
  media        TEXT NOT NULL DEFAULT '{}',
  price_usd    REAL,
  cost_usd     REAL,                                  -- private
  status       TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'reserved', 'sold', 'hidden')),
  source       TEXT NOT NULL DEFAULT 'godiam',
  updated_at   TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS stones_search ON stones (status, kind, shape, carat);

-- One row per import or sync run (catalog seed, Google Drive sync).
CREATE TABLE IF NOT EXISTS sync_runs (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  source      TEXT NOT NULL,
  started_at  TEXT NOT NULL DEFAULT (datetime('now')),
  finished_at TEXT,
  added       INTEGER NOT NULL DEFAULT 0,
  updated     INTEGER NOT NULL DEFAULT 0,
  removed     INTEGER NOT NULL DEFAULT 0,
  note        TEXT
);
