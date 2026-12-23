import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kernelrouter-ledger-"));
process.env.DATA_DIR = dir;

const { getDbInstance, resetDbInstance } = await import("../../src/lib/db/core.ts");
const { attemptWrite } = await import("../../src/lib/usage/usageWriteRetry.ts");
const { backfillKernelTokenLedger, getKernelTokenStats } =
  await import("../../src/lib/db/kernelTokenLedger.ts");

test.after(() => {
  resetDbInstance();
  fs.rmSync(dir, { recursive: true, force: true });
});

function ledgerRows(): Array<Record<string, unknown>> {
  return getDbInstance()
    .prepare("SELECT * FROM kernel_token_ledger ORDER BY id ASC")
    .all() as Array<Record<string, unknown>>;
}

test("live usage writes insert one ledger row per real usage row and count dedup no-ops once", () => {
  const confirmed = {
    provider: "provider-a",
    model: "model-confirmed",
    tokens: { prompt_tokens: 100, completion_tokens: 20, cache_read_input_tokens: 40 },
    timestamp: "2026-12-22T08:00:00.000Z",
  };
  // Exact duplicate: dedup path returns before insertEntry, so no ledger row is added.
  attemptWrite(confirmed);
  attemptWrite(confirmed);

  // Physical distinct attempts opt out of natural-key dedup and are counted separately.
  const distinct = {
    provider: "provider-a",
    model: "model-confirmed",
    tokens: { prompt_tokens: 10, completion_tokens: 5 },
    timestamp: "2026-12-22T08:00:00.000Z",
  };
  attemptWrite(distinct, { deduplicate: false });
  attemptWrite(distinct, { deduplicate: false });

  // Estimated provenance/evidence marks the whole ledger row as estimated, never confirmed.
  attemptWrite({
    provider: "provider-b",
    model: "model-estimated",
    tokens: {
      prompt_tokens: 50,
      completion_tokens: 25,
      estimated: true,
    },
    timestamp: "2026-12-20T09:00:00.000Z",
  });

  const rows = ledgerRows();
  assert.equal(rows.length, 4);
  assert.deepEqual(
    rows.map((row) => [
      row.provider,
      row.model,
      row.input_tokens,
      row.output_tokens,
      row.estimated,
    ]),
    [
      ["provider-a", "model-confirmed", 100, 20, 0],
      ["provider-a", "model-confirmed", 10, 5, 0],
      ["provider-a", "model-confirmed", 10, 5, 0],
      ["provider-b", "model-estimated", 50, 25, 1],
    ]
  );
});

test("ledger aggregates lifetime, windows, daily, provider/model breakdowns and the 10B milestone", () => {
  const now = new Date("2026-12-22T12:00:00.000Z");
  const stats = getKernelTokenStats(now);
  // provider-a: 120 + 15 + 15 = 150 confirmed; provider-b: 75 estimated.
  assert.equal(stats.lifetime.total, 225);
  assert.equal(stats.lifetime.confirmed, 150);
  assert.equal(stats.lifetime.estimated, 75);
  assert.equal(stats.lifetime.input, 170);
  assert.equal(stats.lifetime.output, 55);
  assert.equal(stats.lifetime.cacheRead, 40);
  assert.equal(stats.lifetime.requests, 4);

  assert.equal(stats.today.total, 150);
  assert.equal(stats.today.estimated, 0);
  assert.equal(stats.today.requests, 3);
  assert.equal(stats.last7Days.total, 225);
  assert.equal(stats.last7Days.requests, 4);

  assert.equal(stats.daily.length, 30);
  assert.equal(stats.daily.at(-1)?.date, "2026-12-22");
  assert.equal(stats.daily.at(-1)?.total, 150);
  assert.equal(stats.daily.find((day) => day.date === "2026-12-20")?.estimated, 75);

  assert.deepEqual(stats.providers[0], {
    provider: "provider-a",
    total: 150,
    confirmed: 150,
    estimated: 0,
    requests: 3,
  });
  assert.deepEqual(
    stats.models.map((row) => [row.provider, row.model, row.total, row.estimated]),
    [
      ["provider-a", "model-confirmed", 150, 0],
      ["provider-b", "model-estimated", 75, 75],
    ]
  );

  assert.equal(stats.milestone.target, 10_000_000_000);
  assert.equal(stats.milestone.consumed, 225);
  assert.equal(stats.milestone.remaining, 10_000_000_000 - 225);
  assert.equal(stats.milestone.percent, 0);
  assert.equal(stats.basis.milestoneTarget, 10_000_000_000);
  assert.equal(stats.generatedAt, now.toISOString());
});

test("legacy usage_history rows are backfilled idempotently without double counting", () => {
  const db = getDbInstance();
  db.prepare(
    `INSERT INTO usage_history (provider, model, timestamp, tokens_input, tokens_output, success, usage_provenance)
     VALUES ('legacy-provider', 'legacy-model', '2026-12-19T10:00:00.000Z', 200, 50, 1, NULL)`
  ).run();
  db.prepare(
    `INSERT INTO usage_history (provider, model, timestamp, tokens_input, tokens_output, success, usage_evidence)
     VALUES ('legacy-provider', 'legacy-estimated', '2026-12-18T10:00:00.000Z', 30, 10, 1, ?)`
  ).run(
    JSON.stringify({
      input: { source: "reported" },
      output: { source: "estimated", method: "characters" },
      cacheRead: { source: "unknown" },
      cacheCreation: { source: "reported" },
    })
  );

  assert.equal(backfillKernelTokenLedger(db), 2);
  assert.equal(backfillKernelTokenLedger(db), 0);
  // Re-running stats also triggers the idempotent backfill; totals stay identical.
  const once = getKernelTokenStats(new Date("2026-12-22T12:00:00.000Z"), db);
  const twice = getKernelTokenStats(new Date("2026-12-22T12:00:00.000Z"), db);
  assert.equal(once.lifetime.total, 225 + 250 + 40);
  assert.equal(once.lifetime.confirmed, 150 + 250);
  assert.equal(once.lifetime.estimated, 75 + 40);
  assert.deepEqual(twice.lifetime, once.lifetime);

  const legacyRows = db
    .prepare(
      "SELECT usage_history_id, source, estimated, total_tokens FROM kernel_token_ledger WHERE provider = 'legacy-provider' ORDER BY usage_history_id"
    )
    .all() as Array<Record<string, unknown>>;
  assert.equal(legacyRows.length, 2);
  assert.ok(legacyRows.every((row) => row.source === "backfill"));
  assert.deepEqual(
    legacyRows.map((row) => [row.total_tokens, row.estimated]),
    [
      [250, 0],
      [40, 1],
    ]
  );
});
