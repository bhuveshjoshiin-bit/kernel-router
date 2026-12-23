-- Migration: kernel_token_ledger
-- Version:   20261222061849 (UTC YYYYMMDDHHMMSS; creation order, not merge order)
-- Created by `npm run db:new-migration`. Guide: docs/ops/DATABASE_GUIDE.md
--
-- Rules:
--   * Idempotent DDL: CREATE TABLE IF NOT EXISTS, CREATE INDEX IF NOT EXISTS,
--     DROP ... IF EXISTS, INSERT OR IGNORE. The runner wraps the file in a transaction.
--   * Do not depend on a migration with a NEWER timestamp: files apply in timestamp
--     order (old 001-241 first, then date-named ones, then ee- ones), so a
--     dependency on a newer file breaks fresh databases.
--   * Regenerate the name only while the migration is not merged. Once merged,
--     never rename or delete it (databases that applied it would run it again):
--     create a new migration instead.
--   * Before opening the PR run: npm run test:migrations:fresh
--     and npm run check:migration-numbering

-- KernelRouter persistent token ledger.
--
-- One immutable accounting row per usage_history row. usage_history_id is the
-- idempotency key: the live write path inserts usage_history and its ledger row
-- in the same transaction, and the backfill skips any id already present here.
-- total_tokens mirrors the usage_history convention (logged input + output,
-- where logged input already includes cache tokens when applicable); cache and
-- reasoning counters are stored separately. estimated is 1 only when the source
-- row carries estimated usage provenance or estimated usage evidence.
CREATE TABLE IF NOT EXISTS kernel_token_ledger (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  usage_history_id INTEGER NOT NULL UNIQUE,
  provider TEXT,
  model TEXT,
  connection_id TEXT,
  api_key_id TEXT,
  timestamp TEXT NOT NULL,
  input_tokens INTEGER NOT NULL DEFAULT 0,
  output_tokens INTEGER NOT NULL DEFAULT 0,
  cache_read_tokens INTEGER NOT NULL DEFAULT 0,
  cache_creation_tokens INTEGER NOT NULL DEFAULT 0,
  reasoning_tokens INTEGER NOT NULL DEFAULT 0,
  total_tokens INTEGER NOT NULL DEFAULT 0,
  success INTEGER NOT NULL DEFAULT 0,
  usage_evidence TEXT,
  usage_provenance TEXT,
  estimated INTEGER NOT NULL DEFAULT 0 CHECK (estimated IN (0, 1)),
  source TEXT NOT NULL CHECK (source IN ('live', 'backfill')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_kernel_token_ledger_timestamp
  ON kernel_token_ledger(timestamp);
CREATE INDEX IF NOT EXISTS idx_kernel_token_ledger_provider
  ON kernel_token_ledger(provider);
CREATE INDEX IF NOT EXISTS idx_kernel_token_ledger_model
  ON kernel_token_ledger(model);
