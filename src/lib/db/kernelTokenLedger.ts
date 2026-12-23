import { getDbInstance } from "./core";
import { storedUsageEvidence } from "../usage/storedUsageEvidence";
import type { SqliteAdapter } from "./adapters/types";

/**
 * KernelRouter persistent token ledger.
 *
 * Every `usage_history` row has at most one immutable ledger row keyed by
 * `usage_history_id` (UNIQUE). Live usage writes insert the ledger row in the
 * same SQLite transaction as `usage_history`; deduplicated retries never reach
 * the insert path, so a request is counted once. Existing history is backfilled
 * idempotently with `INSERT OR IGNORE`.
 */

export const KERNEL_TOKEN_MILESTONE_TARGET = 10_000_000_000;

export interface KernelTokenTotals {
  total: number;
  confirmed: number;
  estimated: number;
  input: number;
  output: number;
  cacheRead: number;
  cacheCreation: number;
  reasoning: number;
  requests: number;
}

export interface KernelTokenWindowTotals {
  total: number;
  confirmed: number;
  estimated: number;
  requests: number;
}

export interface KernelTokenDailyPoint extends KernelTokenWindowTotals {
  date: string;
}

export interface KernelTokenProviderStat extends KernelTokenWindowTotals {
  provider: string;
}

export interface KernelTokenModelStat extends KernelTokenWindowTotals {
  provider: string;
  model: string;
}

export interface KernelTokenStats {
  generatedAt: string;
  basis: {
    confirmed: string;
    estimated: string;
    milestoneTarget: number;
  };
  milestone: {
    target: number;
    consumed: number;
    remaining: number;
    percent: number;
  };
  lifetime: KernelTokenTotals;
  today: KernelTokenWindowTotals;
  last7Days: KernelTokenWindowTotals;
  last30Days: KernelTokenWindowTotals;
  daily: KernelTokenDailyPoint[];
  providers: KernelTokenProviderStat[];
  models: KernelTokenModelStat[];
}

type UsageHistoryRow = {
  id: number;
  provider: string | null;
  model: string | null;
  connection_id: string | null;
  api_key_id: string | null;
  timestamp: string;
  tokens_input: number | null;
  tokens_output: number | null;
  tokens_cache_read: number | null;
  tokens_cache_creation: number | null;
  tokens_reasoning: number | null;
  success: number | null;
  usage_evidence: string | null;
  usage_provenance: string | null;
};

type AggregateRow = {
  total_tokens: number | null;
  confirmed_tokens: number | null;
  estimated_tokens: number | null;
  input_tokens: number | null;
  output_tokens: number | null;
  cache_read_tokens: number | null;
  cache_creation_tokens: number | null;
  reasoning_tokens: number | null;
  requests: number | null;
};

type WindowAggregateRow = {
  total_tokens: number | null;
  confirmed_tokens: number | null;
  estimated_tokens: number | null;
  requests: number | null;
};

function nonNegativeInt(value: unknown): number {
  const numeric = typeof value === "bigint" ? Number(value) : Number(value ?? 0);
  if (!Number.isFinite(numeric) || numeric <= 0) return 0;
  return Math.trunc(numeric);
}

function asStringOrNull(value: unknown): string | null {
  return typeof value === "string" && value.trim().length > 0 ? value : null;
}

function utcDateKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function shiftUtcDays(base: Date, days: number): Date {
  return new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate() + days));
}

function insertParamsFromRow(row: UsageHistoryRow, source: "live" | "backfill") {
  const stored = storedUsageEvidence({
    usage_provenance: row.usage_provenance,
    usage_evidence: row.usage_evidence,
  });
  const input = nonNegativeInt(row.tokens_input);
  const output = nonNegativeInt(row.tokens_output);
  return [
    row.id,
    asStringOrNull(row.provider),
    asStringOrNull(row.model),
    asStringOrNull(row.connection_id),
    asStringOrNull(row.api_key_id),
    row.timestamp,
    input,
    output,
    nonNegativeInt(row.tokens_cache_read),
    nonNegativeInt(row.tokens_cache_creation),
    nonNegativeInt(row.tokens_reasoning),
    input + output,
    row.success === 0 ? 0 : 1,
    row.usage_evidence ?? null,
    row.usage_provenance ?? null,
    stored.estimated ? 1 : 0,
    source,
  ];
}

const INSERT_LEDGER_SQL = `
  INSERT OR IGNORE INTO kernel_token_ledger (
    usage_history_id, provider, model, connection_id, api_key_id, timestamp,
    input_tokens, output_tokens, cache_read_tokens, cache_creation_tokens,
    reasoning_tokens, total_tokens, success, usage_evidence, usage_provenance,
    estimated, source
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`;

/**
 * Insert the ledger row for one already-written `usage_history` row. Must be
 * called inside the same transaction as the usage insert so both commit or
 * neither does. Returns true when a new ledger row was written.
 */
export function recordKernelTokenLedgerForUsageRow(
  db: SqliteAdapter,
  usageHistoryId: number,
  source: "live" | "backfill" = "live"
): boolean {
  const row = db
    .prepare<UsageHistoryRow>("SELECT * FROM usage_history WHERE id = ?")
    .get(usageHistoryId);
  if (!row) return false;
  const result = db.prepare(INSERT_LEDGER_SQL).run(...insertParamsFromRow(row, source));
  return result.changes > 0;
}

const BACKFILL_SELECT_SQL = `
  SELECT uh.*
  FROM usage_history uh
  LEFT JOIN kernel_token_ledger l ON l.usage_history_id = uh.id
  WHERE l.usage_history_id IS NULL
  ORDER BY uh.id ASC
`;

/**
 * Copy any `usage_history` rows missing from the ledger. Idempotent: existing
 * ledger rows are skipped by the LEFT JOIN and by the UNIQUE key + OR IGNORE.
 * Returns the number of newly backfilled rows.
 */
export function backfillKernelTokenLedger(db: SqliteAdapter = getDbInstance()): number {
  const missing = db.prepare<UsageHistoryRow>(BACKFILL_SELECT_SQL).all();
  if (missing.length === 0) return 0;
  const insert = db.prepare(INSERT_LEDGER_SQL);
  let inserted = 0;
  db.transaction(() => {
    for (const row of missing) {
      const result = insert.run(...insertParamsFromRow(row, "backfill"));
      if (result.changes > 0) inserted += 1;
    }
  })();
  return inserted;
}

function mapLifetime(row: AggregateRow | undefined): KernelTokenTotals {
  return {
    total: nonNegativeInt(row?.total_tokens),
    confirmed: nonNegativeInt(row?.confirmed_tokens),
    estimated: nonNegativeInt(row?.estimated_tokens),
    input: nonNegativeInt(row?.input_tokens),
    output: nonNegativeInt(row?.output_tokens),
    cacheRead: nonNegativeInt(row?.cache_read_tokens),
    cacheCreation: nonNegativeInt(row?.cache_creation_tokens),
    reasoning: nonNegativeInt(row?.reasoning_tokens),
    requests: nonNegativeInt(row?.requests),
  };
}

function mapWindow(row: WindowAggregateRow | undefined): KernelTokenWindowTotals {
  return {
    total: nonNegativeInt(row?.total_tokens),
    confirmed: nonNegativeInt(row?.confirmed_tokens),
    estimated: nonNegativeInt(row?.estimated_tokens),
    requests: nonNegativeInt(row?.requests),
  };
}

function getWindowTotals(db: SqliteAdapter, sinceDate: string): KernelTokenWindowTotals {
  const row = db
    .prepare<WindowAggregateRow>(
      `SELECT
         COALESCE(SUM(total_tokens), 0) AS total_tokens,
         COALESCE(SUM(CASE WHEN estimated = 0 THEN total_tokens ELSE 0 END), 0) AS confirmed_tokens,
         COALESCE(SUM(CASE WHEN estimated = 1 THEN total_tokens ELSE 0 END), 0) AS estimated_tokens,
         COUNT(*) AS requests
       FROM kernel_token_ledger
       WHERE date(timestamp) >= ?`
    )
    .get(sinceDate);
  return mapWindow(row);
}

/**
 * Read the persistent token ledger and return the dashboard/home aggregate
 * contract. Backfills legacy `usage_history` rows first (idempotent).
 */
export function getKernelTokenStats(
  now: Date = new Date(),
  db: SqliteAdapter = getDbInstance()
): KernelTokenStats {
  backfillKernelTokenLedger(db);

  const todayDate = utcDateKey(now);
  const start7 = utcDateKey(shiftUtcDays(now, -6));
  const start30 = utcDateKey(shiftUtcDays(now, -29));

  const lifetimeRow = db
    .prepare<AggregateRow>(
      `SELECT
         COALESCE(SUM(total_tokens), 0) AS total_tokens,
         COALESCE(SUM(CASE WHEN estimated = 0 THEN total_tokens ELSE 0 END), 0) AS confirmed_tokens,
         COALESCE(SUM(CASE WHEN estimated = 1 THEN total_tokens ELSE 0 END), 0) AS estimated_tokens,
         COALESCE(SUM(input_tokens), 0) AS input_tokens,
         COALESCE(SUM(output_tokens), 0) AS output_tokens,
         COALESCE(SUM(cache_read_tokens), 0) AS cache_read_tokens,
         COALESCE(SUM(cache_creation_tokens), 0) AS cache_creation_tokens,
         COALESCE(SUM(reasoning_tokens), 0) AS reasoning_tokens,
         COUNT(*) AS requests
       FROM kernel_token_ledger`
    )
    .get();
  const lifetime = mapLifetime(lifetimeRow);

  const todayRow = db
    .prepare<WindowAggregateRow>(
      `SELECT
         COALESCE(SUM(total_tokens), 0) AS total_tokens,
         COALESCE(SUM(CASE WHEN estimated = 0 THEN total_tokens ELSE 0 END), 0) AS confirmed_tokens,
         COALESCE(SUM(CASE WHEN estimated = 1 THEN total_tokens ELSE 0 END), 0) AS estimated_tokens,
         COUNT(*) AS requests
       FROM kernel_token_ledger
       WHERE date(timestamp) = ?`
    )
    .get(todayDate);

  const dailyRows = db
    .prepare<WindowAggregateRow & { day: string }>(
      `SELECT
         date(timestamp) AS day,
         COALESCE(SUM(total_tokens), 0) AS total_tokens,
         COALESCE(SUM(CASE WHEN estimated = 0 THEN total_tokens ELSE 0 END), 0) AS confirmed_tokens,
         COALESCE(SUM(CASE WHEN estimated = 1 THEN total_tokens ELSE 0 END), 0) AS estimated_tokens,
         COUNT(*) AS requests
       FROM kernel_token_ledger
       WHERE date(timestamp) >= ? AND date(timestamp) <= ?
       GROUP BY date(timestamp)`
    )
    .all(start30, todayDate);
  const byDay = new Map(dailyRows.map((row) => [row.day, row]));
  const daily: KernelTokenDailyPoint[] = [];
  for (let offset = -29; offset <= 0; offset += 1) {
    const date = utcDateKey(shiftUtcDays(now, offset));
    const row = byDay.get(date);
    daily.push({
      date,
      ...mapWindow(row),
    });
  }

  const providerRows = db
    .prepare<WindowAggregateRow & { provider: string | null }>(
      `SELECT
         provider,
         COALESCE(SUM(total_tokens), 0) AS total_tokens,
         COALESCE(SUM(CASE WHEN estimated = 0 THEN total_tokens ELSE 0 END), 0) AS confirmed_tokens,
         COALESCE(SUM(CASE WHEN estimated = 1 THEN total_tokens ELSE 0 END), 0) AS estimated_tokens,
         COUNT(*) AS requests
       FROM kernel_token_ledger
       GROUP BY provider
       ORDER BY total_tokens DESC, provider ASC`
    )
    .all();

  const modelRows = db
    .prepare<WindowAggregateRow & { provider: string | null; model: string | null }>(
      `SELECT
         provider,
         model,
         COALESCE(SUM(total_tokens), 0) AS total_tokens,
         COALESCE(SUM(CASE WHEN estimated = 0 THEN total_tokens ELSE 0 END), 0) AS confirmed_tokens,
         COALESCE(SUM(CASE WHEN estimated = 1 THEN total_tokens ELSE 0 END), 0) AS estimated_tokens,
         COUNT(*) AS requests
       FROM kernel_token_ledger
       GROUP BY provider, model
       ORDER BY total_tokens DESC, provider ASC, model ASC`
    )
    .all();

  const remaining = Math.max(0, KERNEL_TOKEN_MILESTONE_TARGET - lifetime.total);
  const percent =
    KERNEL_TOKEN_MILESTONE_TARGET > 0
      ? Math.min(100, (lifetime.total / KERNEL_TOKEN_MILESTONE_TARGET) * 100)
      : 0;

  return {
    generatedAt: now.toISOString(),
    basis: {
      confirmed: "Recorded usage rows without estimated provenance or estimated evidence",
      estimated: "Usage rows with estimated provenance or estimated usage evidence",
      milestoneTarget: KERNEL_TOKEN_MILESTONE_TARGET,
    },
    milestone: {
      target: KERNEL_TOKEN_MILESTONE_TARGET,
      consumed: lifetime.total,
      remaining,
      percent: Math.round(percent * 10_000) / 10_000,
    },
    lifetime,
    today: mapWindow(todayRow),
    last7Days: getWindowTotals(db, start7),
    last30Days: getWindowTotals(db, start30),
    daily,
    providers: providerRows.map((row) => ({
      provider: row.provider || "unknown",
      ...mapWindow(row),
    })),
    models: modelRows.map((row) => ({
      provider: row.provider || "unknown",
      model: row.model || "unknown",
      ...mapWindow(row),
    })),
  };
}
