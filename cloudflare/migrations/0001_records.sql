CREATE TABLE IF NOT EXISTS embeddings (
  project_id TEXT NOT NULL,
  revision TEXT NOT NULL,
  vector TEXT NOT NULL,
  PRIMARY KEY(project_id,revision)
);
CREATE TABLE IF NOT EXISTS query_cache (
  key TEXT PRIMARY KEY,
  results TEXT NOT NULL,
  expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS cache_expiry ON query_cache(expires);
CREATE TABLE IF NOT EXISTS daily_usage (
  day TEXT PRIMARY KEY,
  count INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS rate_limits (
  key TEXT PRIMARY KEY,
  count INTEGER NOT NULL,
  expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS rate_expiry ON rate_limits(expires);
CREATE TABLE IF NOT EXISTS runs (
  token TEXT PRIMARY KEY,
  game TEXT NOT NULL,
  started INTEGER NOT NULL,
  used INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS runs_started ON runs(started);
CREATE TABLE IF NOT EXISTS scores (
  game TEXT NOT NULL,
  name_key TEXT NOT NULL,
  nickname TEXT NOT NULL,
  score REAL NOT NULL,
  created INTEGER NOT NULL,
  PRIMARY KEY(game,name_key)
);
CREATE INDEX IF NOT EXISTS score_order ON scores(game,score DESC,created ASC);
