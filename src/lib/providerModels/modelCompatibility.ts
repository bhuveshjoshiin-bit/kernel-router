/**
 * Automatic model compatibility enrichment.
 *
 * Discovery payloads from many providers only carry model ids. The static
 * provider registry and the synced models.dev capability table already know
 * those models' vision/tool/reasoning/context metadata; merge it into the
 * discovered rows so operators do not have to assign compatibility by hand.
 *
 * Precedence: anything the upstream card declared wins. Registry metadata is
 * applied next (provider-specific and offline). models.dev fills only the
 * fields still missing.
 */
import { PROVIDER_ID_TO_ALIAS, PROVIDER_MODELS } from "@omniroute/open-sse/config/providerModels.ts";
import type { RegistryModel } from "@omniroute/open-sse/config/providerRegistry.ts";
import { getSyncedCapability, getSyncedCapabilities } from "@/lib/modelsDevSync";
import { getModelCatalogCacheVersion } from "@/lib/db/readCache";
import type { ModelCapabilityEntry } from "@/lib/modelsDevSync/transform";
import {
  isAnthropicCompatibleProvider,
  isOpenAICompatibleProvider,
} from "@/shared/constants/providers";
import type { SyncedAvailableModel } from "@/lib/db/models/synced";

type CompatibilityFields = Partial<
  Pick<
    SyncedAvailableModel,
    | "supportedEndpoints"
    | "endpointCapabilitySource"
    | "supportedThinkingEfforts"
    | "defaultThinkingEffort"
    | "inputTokenLimit"
    | "contextWindow"
    | "outputTokenLimit"
    | "supportsThinking"
    | "supportsTools"
    | "supportsVideo"
    | "supportsVision"
    | "supportedInputTypes"
  >
>;

export type CompatibilityEnrichable = CompatibilityFields & {
  id: string;
};

function findRegistryModelForCompatibility(
  providerId: string | null | undefined,
  modelId: string
): RegistryModel | null {
  if (!providerId || !modelId) return null;
  const alias = PROVIDER_ID_TO_ALIAS[providerId] || providerId;
  const models = PROVIDER_MODELS[alias] ?? PROVIDER_MODELS[providerId];
  if (!Array.isArray(models) || models.length === 0) return null;

  const normalizedId = modelId.trim();
  if (!normalizedId) return null;

  const exact = models.find(
    (model) =>
      model.id === normalizedId ||
      model.aliases?.includes(normalizedId) ||
      model.liveCatalogIds?.includes(normalizedId)
  );
  if (exact) return exact;

  // Live catalogs sometimes expose a provider-prefixed id
  // (`vendor/model`) for a registry entry registered by its leaf id.
  const leaf = normalizedId.split("/").pop();
  if (leaf && leaf !== normalizedId) {
    return (
      models.find(
        (model) =>
          model.id === leaf || model.aliases?.includes(leaf) || model.liveCatalogIds?.includes(leaf)
      ) ?? null
    );
  }
  return null;
}

function getCompatibilityPatchFromRegistry(
  providerId: string | null | undefined,
  modelId: string
): Partial<CompatibilityEnrichable> {
  const registryModel = findRegistryModelForCompatibility(providerId, modelId);
  if (!registryModel) return {};
  const patch: Partial<CompatibilityEnrichable> = {};

  if (typeof registryModel.supportsVision === "boolean") {
    patch.supportsVision = registryModel.supportsVision;
  }
  if (typeof registryModel.toolCalling === "boolean") {
    patch.supportsTools = registryModel.toolCalling;
  }
  if (registryModel.supportsReasoning === true || registryModel.alwaysReasons === true) {
    patch.supportsThinking = true;
  }
  if (
    Array.isArray(registryModel.supportedThinkingEfforts) &&
    registryModel.supportedThinkingEfforts.length > 0
  ) {
    patch.supportedThinkingEfforts = Array.from(registryModel.supportedThinkingEfforts);
    patch.supportsThinking = true;
  }
  if (typeof registryModel.supportsVideo === "boolean") {
    patch.supportsVideo = registryModel.supportsVideo;
  }
  const inputLimit = registryModel.maxInputTokens ?? registryModel.contextLength;
  if (typeof inputLimit === "number" && inputLimit > 0) {
    patch.inputTokenLimit = inputLimit;
  }
  if (typeof registryModel.contextLength === "number" && registryModel.contextLength > 0) {
    patch.contextWindow = registryModel.contextLength;
  }
  if (typeof registryModel.maxOutputTokens === "number" && registryModel.maxOutputTokens > 0) {
    patch.outputTokenLimit = registryModel.maxOutputTokens;
  }
  if (registryModel.supportsResponses === true) {
    patch.supportedEndpoints = ["chat", "responses"];
    patch.endpointCapabilitySource = "inferred";
  }
  return patch;
}

function parseModalitiesInput(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((entry): entry is string => typeof entry === "string" && entry.length > 0)
      : [];
  } catch {
    return [];
  }
}

function getCompatibilityPatchFromModelsDevEntry(
  entry: ModelCapabilityEntry | null | undefined
): Partial<CompatibilityEnrichable> {
  if (!entry) return {};
  const patch: Partial<CompatibilityEnrichable> = {};
  const inputModalities = parseModalitiesInput(entry.modalities_input);

  if (typeof entry.tool_call === "boolean") patch.supportsTools = entry.tool_call;
  if (typeof entry.reasoning === "boolean") patch.supportsThinking = entry.reasoning;
  if (Array.isArray(entry.reasoning_efforts) && entry.reasoning_efforts.length > 0) {
    patch.supportedThinkingEfforts = entry.reasoning_efforts.filter(
      (effort): effort is string => typeof effort === "string" && effort.length > 0
    );
  }
  if (entry.attachment === true || inputModalities.includes("image")) {
    patch.supportsVision = true;
  } else if (entry.attachment === false && inputModalities.length > 0) {
    patch.supportsVision = false;
  }
  if (typeof entry.limit_context === "number" && entry.limit_context > 0) {
    patch.contextWindow = entry.limit_context;
  }
  const inputLimit = entry.limit_input ?? entry.limit_context;
  if (typeof inputLimit === "number" && inputLimit > 0) {
    patch.inputTokenLimit = inputLimit;
  }
  if (typeof entry.limit_output === "number" && entry.limit_output > 0) {
    patch.outputTokenLimit = entry.limit_output;
  }
  if (inputModalities.length > 0) patch.supportedInputTypes = inputModalities;
  return patch;
}

let crossProviderCapabilityIndex: Map<string, ModelCapabilityEntry | null> | null = null;
let crossProviderCapabilityVersion = -1;

/**
 * Lookup for compatible nodes whose synthetic provider id is not mapped in
 * models.dev. Only an unambiguous model id match is used, so two providers
 * disagreeing on a model's capabilities never leaks one vendor's metadata
 * onto another.
 */
function getCrossProviderModelsDevEntry(modelId: string): ModelCapabilityEntry | null {
  const version = getModelCatalogCacheVersion();
  if (!crossProviderCapabilityIndex || crossProviderCapabilityVersion !== version) {
    const all = getSyncedCapabilities();
    const index = new Map<string, ModelCapabilityEntry | null>();
    for (const models of Object.values(all)) {
      for (const [id, entry] of Object.entries(models)) {
        if (index.has(id)) {
          index.set(id, null);
        } else {
          index.set(id, entry);
        }
      }
    }
    crossProviderCapabilityIndex = index;
    crossProviderCapabilityVersion = version;
  }
  return crossProviderCapabilityIndex.get(modelId) ?? null;
}

function isSynthesizedCompatibleProvider(providerId: string): boolean {
  return isOpenAICompatibleProvider(providerId) || isAnthropicCompatibleProvider(providerId);
}

export function getModelsDevCompatibilityPatch(
  providerId: string | null | undefined,
  modelId: string
): Partial<CompatibilityEnrichable> {
  if (!providerId || !modelId) return {};
  try {
    let entry = getSyncedCapability(providerId, modelId);
    if (!entry && isSynthesizedCompatibleProvider(providerId)) {
      entry = getCrossProviderModelsDevEntry(modelId);
    }
    return getCompatibilityPatchFromModelsDevEntry(entry);
  } catch {
    return {};
  }
}

/** Only fill fields the row does not already declare. */
export function mergeMissingCompatibility<T extends CompatibilityEnrichable>(
  model: T,
  patch: CompatibilityFields
): T & CompatibilityFields {
  const additions: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined) continue;
    if ((model as Record<string, unknown>)[key] !== undefined) continue;
    additions[key] = value;
  }
  return Object.keys(additions).length > 0
    ? ({ ...model, ...additions } as T & CompatibilityFields)
    : (model as T & CompatibilityFields);
}

/** Apply offline registry compatibility metadata (no database/network). */
export function enrichWithRegistryCompatibility<T extends CompatibilityEnrichable>(
  providerId: string | null | undefined,
  model: T
): T & CompatibilityFields {
  const patch = getCompatibilityPatchFromRegistry(providerId, model.id);
  return mergeMissingCompatibility(model, patch);
}

/** Apply registry + synced models.dev compatibility metadata. */
export function enrichWithCompatibility<T extends CompatibilityEnrichable>(
  providerId: string | null | undefined,
  model: T
): T & CompatibilityFields {
  const withRegistry = enrichWithRegistryCompatibility(providerId, model);
  const modelsDevPatch = getModelsDevCompatibilityPatch(providerId, model.id);
  return mergeMissingCompatibility(withRegistry, modelsDevPatch);
}

export function enrichModelsWithCompatibility<T extends CompatibilityEnrichable>(
  providerId: string | null | undefined,
  models: readonly T[]
): Array<T & CompatibilityFields> {
  return models.map((model) => enrichWithCompatibility(providerId, model));
}

/** Apply only the synced models.dev compatibility metadata. */
export function enrichWithModelsDevCompatibility<T extends CompatibilityEnrichable>(
  providerId: string | null | undefined,
  models: readonly T[]
): Array<T & CompatibilityFields> {
  return models.map((model) =>
    mergeMissingCompatibility(model, getModelsDevCompatibilityPatch(providerId, model.id))
  );
}

/** Reset the cross-provider index when synced capabilities change. */
export function resetCompatibilityEnrichmentCache(): void {
  crossProviderCapabilityIndex = null;
  crossProviderCapabilityVersion = -1;
}
