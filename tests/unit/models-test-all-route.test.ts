import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dataDir = mkdtempSync(join(tmpdir(), "omniroute-models-test-all-"));
process.env.DATA_DIR = dataDir;
process.env.OMNIROUTE_DISABLE_AUTH = "1";
delete process.env.REQUIRE_API_KEY;

const core = await import("@/lib/db/core");
const { createProviderConnection } = await import("@/lib/db/providers");
const route = await import("@/app/api/models/test-all/route");
const originalFetch = globalThis.fetch;

before(() => {
  core.resetDbInstance();
  core.getDbInstance();
});

after(() => {
  globalThis.fetch = originalFetch;
  core.resetDbInstance();
  rmSync(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
});

test("test-all returns 409 when provider has no active connections", async () => {
  await createProviderConnection({
    provider: "inactive-provider",
    authType: "apikey",
    name: "inactive-provider-connection",
    apiKey: "test-inactive-provider-key",
    isActive: false,
  });

  const response = await route.POST(
    new Request("http://localhost/api/models/test-all", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        providerId: "inactive-provider",
        modelIds: ["test-model"],
      }),
    })
  );

  assert.equal(response.status, 409);
  assert.deepEqual(await response.json(), {
    error: { message: "Provider inactive-provider has no active connections" },
  });
});


test("test-all skips a provider-policy non-chat model without dispatching upstream", async () => {
  let fetchCalls = 0;
  globalThis.fetch = (async () => {
    fetchCalls += 1;
    throw new Error("non-chat model test must not dispatch");
  }) as typeof fetch;

  const response = await route.POST(
    new Request("http://localhost/api/models/test-all", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        providerId: "nvidia",
        modelIds: ["nvidia/nvclip"],
      }),
    })
  );
  assert.equal(response.status, 200);
  const body = (await response.json()) as {
    results: Record<string, { skipped?: boolean; error?: string }>;
  };
  assert.equal(fetchCalls, 0);
  assert.equal(body.results["nvidia/nvclip"]?.skipped, true);
});

test("test-all skips unavailable local CLI providers without dispatching upstream", async () => {
  let fetchCalls = 0;
  globalThis.fetch = (async () => {
    fetchCalls += 1;
    throw new Error("unavailable local CLI test must not dispatch");
  }) as typeof fetch;

  const response = await route.POST(
    new Request("http://localhost/api/models/test-all", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        providerId: "devin-cli-agentic",
        modelIds: ["devin-cli-agentic/claude-sonnet-4-6"],
      }),
    })
  );
  assert.equal(response.status, 200);
  const body = (await response.json()) as {
    results: Record<string, { skipped?: boolean; error?: string }>;
  };
  assert.equal(fetchCalls, 0);
  assert.equal(body.results["devin-cli-agentic/claude-sonnet-4-6"]?.skipped, true);
});

test("test-all skips Freebuff batch tests without dispatching upstream", async () => {
  let fetchCalls = 0;
  globalThis.fetch = (async () => {
    fetchCalls += 1;
    throw new Error("Freebuff batch test must not dispatch");
  }) as typeof fetch;

  const response = await route.POST(
    new Request("http://localhost/api/models/test-all", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        providerId: "freebuff",
        modelIds: ["deepseek/deepseek-v4-flash"],
      }),
    })
  );
  assert.equal(response.status, 200);
  const body = (await response.json()) as {
    results: Record<string, { skipped?: boolean; error?: string }>;
  };
  assert.equal(fetchCalls, 0);
  assert.equal(body.results["deepseek/deepseek-v4-flash"]?.skipped, true);
});
