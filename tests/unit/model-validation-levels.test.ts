import test from "node:test";
import assert from "node:assert/strict";
import { resolveModelValidationLevels } from "../../src/shared/utils/modelValidationLevels.ts";

test("resolves connection health independently from availability and inference", () => {
  assert.deepEqual(resolveModelValidationLevels({}), {
    connection: { status: "unknown" },
    availability: { status: "available" },
    inference: { status: "untested" },
  });

  assert.deepEqual(resolveModelValidationLevels({ providerHealth: "degraded", hidden: true }), {
    connection: { status: "degraded" },
    availability: { status: "hidden" },
    inference: { status: "untested" },
  });

  assert.deepEqual(resolveModelValidationLevels({ providerHealth: "down" }), {
    connection: { status: "down" },
    availability: { status: "unavailable" },
    inference: { status: "untested" },
  });
});

test("a stored inference result is never inferred from connection health", () => {
  const ok = resolveModelValidationLevels({
    providerHealth: "healthy",
    testResult: { status: "ok", latencyMs: 120, testedAt: 1_700_000_000_000 },
  });
  assert.deepEqual(ok, {
    connection: { status: "ok" },
    availability: { status: "available" },
    inference: { status: "ok", latencyMs: 120, testedAt: 1_700_000_000_000 },
  });

  const failedWhileHealthy = resolveModelValidationLevels({
    providerHealth: "healthy",
    testResult: { status: "error" },
  });
  assert.equal(failedWhileHealthy.connection.status, "ok");
  assert.equal(failedWhileHealthy.availability.status, "available");
  assert.equal(failedWhileHealthy.inference.status, "error");

  const slowWhileDegraded = resolveModelValidationLevels({
    providerHealth: "degraded",
    hidden: true,
    testResult: { status: "slow", latencyMs: 9000 },
  });
  assert.deepEqual(slowWhileDegraded, {
    connection: { status: "degraded" },
    availability: { status: "hidden" },
    inference: { status: "slow", latencyMs: 9000 },
  });

  const hiddenHealthDown = resolveModelValidationLevels({
    providerHealth: "down",
    hidden: true,
  });
  assert.equal(hiddenHealthDown.connection.status, "down");
  assert.equal(hiddenHealthDown.availability.status, "hidden");
  assert.equal(hiddenHealthDown.inference.status, "untested");
});
