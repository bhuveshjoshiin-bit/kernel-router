import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

const TEST_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "omniroute-opencode-catalog-"));
process.env.DATA_DIR = TEST_DATA_DIR;
process.env.API_KEY_SECRET = process.env.API_KEY_SECRET || "opencode-catalog-test-secret";

fs.mkdirSync(TEST_DATA_DIR, { recursive: true });
const core = await import("../../src/lib/db/core.ts");
core.getDbInstance();
const opencodeCatalog = await import("../../src/lib/providers/opencodeCatalog.ts");
const { buildNoAuthModelsResponse } =
  await import("../../src/app/api/providers/[id]/models/modelRouteProjection.ts");
const { getUnifiedModelsResponse } = await import("../../src/app/api/v1/models/catalog.ts");

test.after(() => {
  core.resetDbInstance();
  opencodeCatalog.clearOpencodeCatalogCacheForTests();
  fs.rmSync(TEST_DATA_DIR, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
});

function writeCatalogFixture(): void {
  const snapshot = opencodeCatalog.buildOpencodeCatalogSnapshot(
    {
      providers: [
        {
          id: "opencode",
          models: {
            "deepseek-v4.1-flash-free": {
              name: "DeepSeek V4.1 Flash Free",
              cost: { input: 0, output: 0 },
              limit: { context: 300_000, output: 64_000 },
              capabilities: { toolcall: true, reasoning: true, input: { image: true } },
            },
            "extra-catalog-free": {
              name: "Extra Catalog Free",
              cost: { input: 0, output: 0 },
              limit: { context: 128_000, output: 16_000 },
              capabilities: { toolcall: true, reasoning: false, input: { image: false } },
            },
          },
        },
      ],
      default: { opencode: "opencode" },
    },
    "http://127.0.0.1:4096"
  );
  assert.ok(snapshot, "fixture snapshot must parse");
  const cacheFile = opencodeCatalog.opencodeCatalogCachePath();
  fs.mkdirSync(path.dirname(cacheFile), { recursive: true });
  fs.writeFileSync(cacheFile, JSON.stringify(snapshot), "utf8");
  opencodeCatalog.clearOpencodeCatalogCacheForTests();
}

test("opencode-server model discovery projects the cached /config/providers snapshot", async () => {
  writeCatalogFixture();
  const response = await buildNoAuthModelsResponse("opencode-server", "conn-1", false, true);
  assert.equal(response.status, 200);
  const body = (await response.json()) as {
    models?: Array<{
      id: string;
      name: string;
      context_length?: number;
      max_output_tokens?: number;
      capabilities?: Record<string, boolean>;
      supportedEndpoints?: string[];
    }>;
  };
  const ids = (body.models ?? []).map((model) => model.id).sort();
  assert.deepEqual(ids, ["deepseek-v4.1-flash-free", "extra-catalog-free"]);
  const deepseek = body.models?.find((model) => model.id === "deepseek-v4.1-flash-free");
  assert.equal(deepseek?.context_length, 300_000);
  assert.equal(deepseek?.max_output_tokens, 64_000);
  assert.equal(deepseek?.capabilities?.vision, true);
  assert.equal(deepseek?.capabilities?.tools, true);
  assert.deepEqual(deepseek?.supportedEndpoints, ["chat"]);
});

test("/v1/models injects cached opencode-server rows without duplicating pinned ids", async () => {
  writeCatalogFixture();
  const response = await getUnifiedModelsResponse(
    new Request("http://localhost/api/v1/models")
  );
  assert.equal(response.status, 200);
  const body = (await response.json()) as {
    data?: Array<{
      id: string;
      context_length?: number;
      capabilities?: Record<string, boolean>;
    }>;
  };
  const ids = (body.data ?? []).map((model) => model.id);
  assert.equal(
    ids.filter((id) => id === "ocs/deepseek-v4.1-flash-free").length,
    1,
    "pinned and cached rows must not duplicate"
  );
  assert.equal(ids.filter((id) => id === "ocs/extra-catalog-free").length, 1);
  assert.equal(ids.filter((id) => id === "ocs/big-pickle").length, 1);
  const deepseek = body.data?.find((model) => model.id === "ocs/deepseek-v4.1-flash-free");
  assert.equal(deepseek?.context_length, 300_000);
  assert.equal(deepseek?.capabilities?.tools, true);
});
