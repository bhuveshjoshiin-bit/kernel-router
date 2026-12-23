import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { makeManagementSessionRequest } from "../../helpers/managementSession.ts";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kernelrouter-token-stats-route-"));
process.env.DATA_DIR = dir;

const { getDbInstance, resetDbInstance } = await import("../../../src/lib/db/core.ts");
const { attemptWrite } = await import("../../../src/lib/usage/usageWriteRetry.ts");
const settings = await import("../../../src/lib/db/settings.ts");
const route = await import("../../../src/app/api/system/token-stats/route.ts");

test.after(() => {
  resetDbInstance();
  fs.rmSync(dir, { recursive: true, force: true });
});

test("GET /api/system/token-stats allows the open local dashboard when login is disabled", async () => {
  const response = await route.GET(new Request("http://localhost/api/system/token-stats"));
  assert.equal(response.status, 200);
  assert.match(response.headers.get("cache-control") ?? "", /no-store/);
  const body = await response.json();
  assert.equal(body.lifetime.total, 0);
  assert.equal(body.milestone.consumed, 0);
});

test("GET /api/system/token-stats requires management auth when login is enabled", async () => {
  const previousInitialPassword = process.env.INITIAL_PASSWORD;
  process.env.INITIAL_PASSWORD = "test-initial-password";
  await settings.updateSettings({ requireLogin: true });
  try {
    const response = await route.GET(new Request("http://localhost/api/system/token-stats"));
    assert.equal(response.status, 401);
    assert.equal(response.headers.get("cache-control"), null);

    const authorized = await route.GET(
      await makeManagementSessionRequest("http://localhost/api/system/token-stats")
    );
    assert.equal(authorized.status, 200);
  } finally {
    await settings.updateSettings({ requireLogin: false });
    if (previousInitialPassword === undefined) delete process.env.INITIAL_PASSWORD;
    else process.env.INITIAL_PASSWORD = previousInitialPassword;
  }
});

test("GET /api/system/token-stats returns persistent ledger payload with no-store headers", async () => {
  attemptWrite({
    provider: "provider-route",
    model: "model-route",
    tokens: { prompt_tokens: 120, completion_tokens: 30 },
    timestamp: "2026-12-22T09:00:00.000Z",
  });
  attemptWrite({
    provider: "provider-route",
    model: "model-estimated",
    tokens: { prompt_tokens: 20, completion_tokens: 10, estimated: true },
    timestamp: "2026-12-22T09:05:00.000Z",
  });

  const request = await makeManagementSessionRequest("http://localhost/api/system/token-stats");
  const response = await route.GET(request);
  assert.equal(response.status, 200);
  assert.match(response.headers.get("cache-control") ?? "", /no-store/);
  const body = await response.json();
  assert.equal(body.lifetime.total, 180);
  assert.equal(body.lifetime.confirmed, 150);
  assert.equal(body.lifetime.estimated, 30);
  assert.equal(body.lifetime.requests, 2);
  assert.equal(body.milestone.target, 10_000_000_000);
  assert.equal(body.milestone.consumed, 180);
  assert.equal(body.basis.milestoneTarget, 10_000_000_000);
  assert.equal(body.providers[0].provider, "provider-route");
  assert.equal(body.models.length, 2);

  // A second read returns the same lifetime totals (never resets or double-counts).
  const again = await (
    await route.GET(await makeManagementSessionRequest("http://localhost/api/system/token-stats"))
  ).json();
  assert.equal(again.lifetime.total, 180);
  assert.equal(getDbInstance().prepare("SELECT COUNT(*) AS n FROM kernel_token_ledger").get().n, 2);
});
