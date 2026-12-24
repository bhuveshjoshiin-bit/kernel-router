import { z } from "zod";
import { getRegistryEntry } from "@omniroute/open-sse/config/providerRegistry.ts";
import { INFERBASE_AUTO_MODEL } from "@omniroute/open-sse/config/providers/registry/inferbase/index.ts";
import { buildJamaiBaseProjectHeaders } from "@omniroute/open-sse/config/providers/registry/jamaibase/index.ts";
import { asRecord } from "./discovery/helpers";
import {
  parseCheaperInferenceModels,
  parseRegistryModelsResponse,
  type ProviderModelsConfigEntry,
} from "./discovery/providerModelsConfig";

const inferbaseAutoModel = z.object({ id: z.literal(INFERBASE_AUTO_MODEL) });

/**
 * Derive a models-discovery config from the provider's registry `modelsUrl`
 * when the provider is absent from the hardcoded PROVIDER_MODELS_CONFIG.
 *
 * Returns a config object with Bearer auth suitable for fetching an
 * OpenAI-compatible `/v1/models` endpoint, or `undefined` when the
 * registry entry has no `modelsUrl`.
 */
function parseFreebuffPaidModels(data: unknown): unknown[] {
  return parseRegistryModelsResponse(data).flatMap((value) => {
    const row = asRecord(value);
    const id = typeof row.id === "string" ? row.id.trim() : "";
    if (!id) return [];
    const capabilities = asRecord(row.capabilities);
    return [
      {
        ...row,
        id,
        name: typeof row.name === "string" && row.name ? row.name : id,
        owned_by: "freebuff",
        ...(typeof capabilities.toolCalls === "boolean"
          ? { supportsTools: capabilities.toolCalls }
          : {}),
      },
    ];
  });
}

export function deriveConfigFromRegistryModelsUrl(
  provider: string
): ProviderModelsConfigEntry | undefined {
  const entry = getRegistryEntry(provider);
  if (typeof entry?.modelsUrl === "string" && entry.modelsUrl.length > 0) {
    if (entry.id === "jamaibase") {
      return {
        url: `${entry.modelsUrl}?capabilities=chat`,
        method: "GET",
        headers: {},
        buildHeaders: (token, connection) => ({
          Authorization: `Bearer ${token}`,
          ...buildJamaiBaseProjectHeaders(asRecord(connection?.providerSpecificData).projectId),
        }),
        parseResponse: parseRegistryModelsResponse,
      };
    }
    let parseResponse = parseRegistryModelsResponse;
    if (entry.id === "cheaperinference") parseResponse = parseCheaperInferenceModels;
    // Freebuff's official paid catalog publishes per-model capabilities
    // (chat/streaming/toolCalls) and no token limits.
    if (entry.id === "freebuff") parseResponse = parseFreebuffPaidModels;
    // Inferbase lists paid and pinned models upstream, while the executor exposes Auto.
    if (entry.id === "inferbase") {
      parseResponse = (data) =>
        parseRegistryModelsResponse(data).filter(
          (model) => inferbaseAutoModel.safeParse(model).success
        );
    }
    return {
      url: entry.modelsUrl,
      method: "GET",
      authHeader: "Authorization",
      authPrefix: "Bearer ",
      headers: {
        "Content-Type": "application/json",
        ...(entry.extraHeaders ?? {}),
      },
      parseResponse,
    };
  }
  return undefined;
}
