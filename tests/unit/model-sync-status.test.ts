import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kernelrouter-model-sync-status-"));
process.env.DATA_DIR = dir;

const { resetDbInstance } = await import("../../src/lib/db/core.ts");
const scheduler = await import("../../src/shared/services/modelSyncScheduler.ts");

test.after(() => {
  scheduler.stopModelSyncScheduler();
  resetDbInstance();
  fs.rmSync(dir, { recursive: true, force: true });
});

test("getModelSyncStatus reports configured interval, running state and persisted last sync", async () => {
  const previous = process.env.MODEL_SYNC_INTERVAL_HOURS;
  process.env.MODEL_SYNC_INTERVAL_HOURS = "0.5";
  try {
    scheduler.stopModelSyncScheduler();
    const stopped = await scheduler.getModelSyncStatus();
    assert.equal(stopped.running, false);
    assert.equal(stopped.intervalMs, null);
    assert.equal(stopped.configuredIntervalMs, 1_800_000);
    assert.equal(stopped.startupDelayMs, 90_000);
    assert.equal(stopped.staggerOffsetMs, 2_700_000);
    assert.equal(stopped.lastSyncAt, null);
    assert.equal(stopped.lastCycle, null);

    assert.equal(scheduler.startModelSyncScheduler(), true);
    const running = await scheduler.getModelSyncStatus();
    assert.equal(running.running, true);
    assert.equal(running.intervalMs, 1_800_000);
    assert.equal(running.configuredIntervalMs, 1_800_000);
  } finally {
    scheduler.stopModelSyncScheduler();
    if (previous === undefined) delete process.env.MODEL_SYNC_INTERVAL_HOURS;
    else process.env.MODEL_SYNC_INTERVAL_HOURS = previous;
  }
});

test("getModelSyncStatus reports a disabled interval when MODEL_SYNC_INTERVAL_HOURS=0", async () => {
  const previous = process.env.MODEL_SYNC_INTERVAL_HOURS;
  process.env.MODEL_SYNC_INTERVAL_HOURS = "0";
  try {
    scheduler.stopModelSyncScheduler();
    const status = await scheduler.getModelSyncStatus();
    assert.equal(status.running, false);
    assert.equal(status.configuredIntervalMs, null);
    assert.equal(status.intervalMs, null);
  } finally {
    if (previous === undefined) delete process.env.MODEL_SYNC_INTERVAL_HOURS;
    else process.env.MODEL_SYNC_INTERVAL_HOURS = previous;
  }
});
