import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const TEST_DATA_DIR = fs.mkdtempSync(
  path.join(os.tmpdir(), "omniroute-model-compat-enrichment-")
);
process.env.DATA_DIR = TEST_DATA_DIR;

const { normalizeDiscoveredModels } = await import("../../src/lib/providerModels/modelDiscovery.ts");
const {
  enrichWithCompatibility,
  enrichWithModelsDevCompatibility,
  resetCompatibilityEnrichmentCache,
} = await import("../../src/lib/providerModels/modelCompatibility.ts");
const core = await import("../../src/lib/db/core.ts");
const modelsDb = await import("../../src/lib/db/models.ts");
const modelsDevSync = await import("../../src/lib/modelsDevSync.ts");
const { importManagedModels } = await import("../../src/lib/providerModels/managedModelImport.ts");

test("discovery fills missing compatibility from the static registry", () => {
  const [model] = normalizeDiscoveredModels(
    [{ id: "moonshotai/kimi-k3.1-pro" }],
    "nvidia"
  );

  assert.equal(model.supportsVision, true);
  assert.equal(model.supportsTools, true);
  assert.equal(model.supportsThinking, true);
  assert.equal(model.inputTokenLimit, 1048576);
  assert.equal(model.contextWindow, 1048576);
  assert.equal(model.outputTokenLimit, 65536);
});

test("upstream-declared compatibility wins over registry metadata", () => {
  const [model] = normalizeDiscoveredModels(
    [
      {
        id: "moonshotai/kimi-k3.1-pro",
        supportsVision: false,
        supportsTools: false,
        supportsThinking: false,
        input_modalities: ["text"],
      },
    ],
    "nvidia"
  );

  assert.equal(model.supportsVision, false);
  assert.equal(model.supportsTools, false);
  assert.equal(model.supportsThinking, false);
  assert.deepEqual(model.supportedInputTypes, ["text"]);
});

test("models.dev compatibility fills missing fields without overriding declared values", () => {
  const enriched = enrichWithCompatibility("some-custom-provider", {
    id: "vision-model",
    supportsVision: false,
  });
  // No synced row in this isolated test — registry has no entry either, so the
  // explicit false survives untouched.
  assert.equal(enriched.supportsVision, false);
  assert.equal(enriched.supportsTools, undefined);
});

test.after(() => {
  resetCompatibilityEnrichmentCache();
  core.resetDbInstance();
  fs.rmSync(TEST_DATA_DIR, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
});

test("managed import preserves compatibility metadata on chat rows", async () => {
  core.resetDbInstance();
  await importManagedModels({
    providerId: "nvidia",
    connectionId: "conn-compat-1",
    mode: "sync",
    fetchedModels: [
      { id: "moonshotai/kimi-k3.1-pro" },
      {
        id: "declared-model",
        source: "imported",
        supportedEndpoints: ["chat", "responses"],
        endpointCapabilitySource: "declared",
        supportsVision: false,
        supportsTools: false,
        supportedInputTypes: ["text"],
        modelType: "chat",
      },
    ],
  });

  const synced = await modelsDb.getSyncedAvailableModelsForConnection("nvidia", "conn-compat-1");
  const enriched = synced.find((row) => row.id === "moonshotai/kimi-k3.1-pro");
  assert.ok(enriched, "expected registry model in synced rows");
  assert.equal(enriched.supportsVision, true);
  assert.equal(enriched.supportsTools, true);
  assert.equal(enriched.supportsThinking, true);
  assert.equal(enriched.contextWindow, 1048576);
  assert.equal(enriched.outputTokenLimit, 65536);

  const declared = synced.find((row) => row.id === "declared-model");
  assert.ok(declared, "expected declared model in synced rows");
  assert.equal(declared.supportsVision, false);
  assert.equal(declared.supportsTools, false);
  assert.equal(declared.endpointCapabilitySource, "declared");
  assert.deepEqual(declared.supportedInputTypes, ["text"]);
  assert.deepEqual(declared.supportedEndpoints, ["chat", "responses"]);
  assert.equal(declared.modelType, "chat");
});

test("custom model creation persists manual compatibility metadata", async () => {
  core.resetDbInstance();
  await modelsDb.addCustomModel(
    "nvidia",
    "manual-compat-model",
    "Manual Compat Model",
    "manual",
    "chat-completions",
    ["chat"],
    undefined,
    {},
    undefined,
    undefined,
    undefined,
    {
      supportsTools: true,
      supportsThinking: true,
      supportedThinkingEfforts: ["low", "high"],
      contextWindow: 131072,
    }
  );

  const customModels = (await modelsDb.getCustomModels("nvidia")) as Array<Record<string, unknown>>;
  const manual = customModels.find((row) => row.id === "manual-compat-model");
  assert.ok(manual, "expected manual custom model");
  assert.equal(manual.supportsTools, true);
  assert.equal(manual.supportsThinking, true);
  assert.deepEqual(manual.supportedThinkingEfforts, ["low", "high"]);
  assert.equal(manual.contextWindow, 131072);
});

test("models.dev metadata enriches unknown provider models automatically", () => {
  core.resetDbInstance();
  modelsDevSync.saveModelsDevCapabilities({
    "demo-provider": {
      "demo-vision": {
        tool_call: true,
        reasoning: true,
        reasoning_efforts: ["low", "high"],
        attachment: true,
        structured_output: null,
        temperature: null,
        modalities_input: JSON.stringify(["text", "image"]),
        modalities_output: JSON.stringify(["text"]),
        knowledge_cutoff: null,
        release_date: null,
        last_updated: null,
        status: null,
        family: null,
        open_weights: null,
        limit_context: 200000,
        limit_input: 190000,
        limit_output: 16000,
        interleaved_field: null,
      },
    },
  });
  resetCompatibilityEnrichmentCache();

  const [enriched] = enrichWithModelsDevCompatibility("demo-provider", [
    { id: "demo-vision" },
  ]);
  assert.ok(enriched);
  assert.equal(enriched.supportsVision, true);
  assert.equal(enriched.supportsTools, true);
  assert.equal(enriched.supportsThinking, true);
  assert.deepEqual(enriched.supportedThinkingEfforts, ["low", "high"]);
  assert.equal(enriched.contextWindow, 200000);
  assert.equal(enriched.inputTokenLimit, 190000);
  assert.equal(enriched.outputTokenLimit, 16000);
  assert.deepEqual(enriched.supportedInputTypes, ["text", "image"]);
});
