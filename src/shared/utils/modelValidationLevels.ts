import type { CatalogTestResult } from "@/app/(dashboard)/dashboard/models/catalogTestStorage";

export type ConnectionValidationStatus = "ok" | "degraded" | "down" | "unknown";
export type AvailabilityValidationStatus = "available" | "hidden" | "unavailable";
export type InferenceValidationStatus = "untested" | "ok" | "slow" | "error";

export interface ModelValidationLevels {
  connection: { status: ConnectionValidationStatus };
  availability: { status: AvailabilityValidationStatus };
  inference: {
    status: InferenceValidationStatus;
    latencyMs?: number;
    testedAt?: number;
  };
}

export interface ModelValidationInput {
  providerHealth?: "healthy" | "degraded" | "down";
  hidden?: boolean;
  testResult?: CatalogTestResult;
}

/**
 * Three-level model validation:
 *  1. Connection — the provider's connection health (health-matrix / connection check).
 *  2. Availability — whether the model is exposed in the catalog for routing.
 *  3. Inference — the latest real model test result (never inferred from the other levels).
 */
export function resolveModelValidationLevels(input: ModelValidationInput): ModelValidationLevels {
  const connectionStatus: ConnectionValidationStatus =
    input.providerHealth === "healthy"
      ? "ok"
      : input.providerHealth === "degraded"
        ? "degraded"
        : input.providerHealth === "down"
          ? "down"
          : "unknown";

  const availabilityStatus: AvailabilityValidationStatus =
    input.hidden === true
      ? "hidden"
      : input.providerHealth === "down"
        ? "unavailable"
        : "available";

  const inferenceStatus: InferenceValidationStatus = input.testResult?.status ?? "untested";

  return {
    connection: { status: connectionStatus },
    availability: { status: availabilityStatus },
    inference: {
      status: inferenceStatus,
      ...(typeof input.testResult?.latencyMs === "number"
        ? { latencyMs: input.testResult.latencyMs }
        : {}),
      ...(typeof input.testResult?.testedAt === "number"
        ? { testedAt: input.testResult.testedAt }
        : {}),
    },
  };
}
