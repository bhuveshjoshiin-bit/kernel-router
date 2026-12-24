/**
 * Cached model catalog of the operator's local `opencode serve` process.
 *
 * KernelRoute's opencode-server provider has no DB connection row, so the
 * normal synced-models store cannot carry its catalog. The boot bootstrap asks
 * the server for `GET /config/providers`, reduces the response to a compact,
 * bounded snapshot, and writes it under DATA_DIR/cache so `/v1/models` and the
 * provider's model-discovery route can publish it without another request.
 *
 * The cache is deliberately small and best-effort: a missing or unreachable
 * server leaves any previous snapshot in place, and nothing here throws into
 * the caller's boot or request path.
 */
import fs from "node:fs";
import path from "node:path";

import {
  parseCatalog,
  type CatalogPayload,
} from "@omniroute/open-sse/services/opencodeServerWire.ts";
import {
  getOpencodeAuthHeaders,
  resolveOpencodeServerUrl,
} from "@omniroute/open-sse/services/opencodeServerEndpoint.ts";
import { readOpencodeServerSettings } from "@omniroute/open-sse/services/opencodeServerSettings.ts";
import { invalidateModelCatalogCache } from "@/lib/db/readCache";

export const OPENCODE_CATALOG_FILE = "opencode-catalog.json";
export const OPENCODE_CATALOG_TTL_MS = 5 * 60 * 1000;
export const OPENCODE_CATALOG_MAX_MODELS = 500;

export type OpencodeCachedModel = {
  id: string;
  name: string;
  providerID: string;
  isFree: boolean;
  contextLength: number;
  outputLimit: number;
  toolCalling: boolean;
  reasoning: boolean;
  image: boolean;
};

export type OpencodeCatalogSnapshot = {
  fetchedAt: string;
  url: string;
  models: OpencodeCachedModel[];
};

const GLOBAL_KEY = "__kernelroute_opencode_catalog_cache__";
const globalStore = globalThis as unknown as {
  [GLOBAL_KEY]?: OpencodeCatalogSnapshot | null;
};

function dataDir(): string {
  return process.env.DATA_DIR?.trim() || path.join(process.cwd(), "data");
}

export function opencodeCatalogCachePath(): string {
  return path.join(dataDir(), "cache", OPENCODE_CATALOG_FILE);
}

function isFiniteNonNegative(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function normalizeSnapshot(value: unknown): OpencodeCatalogSnapshot | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  const modelsRaw = record.models;
  if (!Array.isArray(modelsRaw)) return null;
  const models: OpencodeCachedModel[] = [];
  const seen = new Set<string>();
  for (const item of modelsRaw.slice(0, OPENCODE_CATALOG_MAX_MODELS)) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const row = item as Record<string, unknown>;
    const id = typeof row.id === "string" ? row.id.trim() : "";
    if (!id || seen.has(id)) continue;
    seen.add(id);
    models.push({
      id,
      name: typeof row.name === "string" && row.name.trim() ? row.name.trim() : id,
      providerID:
        typeof row.providerID === "string" && row.providerID.trim() ? row.providerID.trim() : "opencode",
      isFree: row.isFree === true,
      contextLength: isFiniteNonNegative(row.contextLength) ? row.contextLength : 0,
      outputLimit: isFiniteNonNegative(row.outputLimit) ? row.outputLimit : 0,
      toolCalling: row.toolCalling === true,
      reasoning: row.reasoning === true,
      image: row.image === true,
    });
  }
  if (models.length === 0) return null;
  return {
    fetchedAt:
      typeof record.fetchedAt === "string" && record.fetchedAt
        ? record.fetchedAt
        : new Date(0).toISOString(),
    url: typeof record.url === "string" ? record.url : "",
    models,
  };
}

export function buildOpencodeCatalogSnapshot(
  payload: CatalogPayload | null | undefined,
  url: string,
  now: number = Date.now()
): OpencodeCatalogSnapshot | null {
  const parsed = parseCatalog(payload);
  const models: OpencodeCachedModel[] = [];
  const seen = new Set<string>();
  for (const model of [...parsed.byModel.values()].sort((a, b) =>
    a.modelID.localeCompare(b.modelID)
  )) {
    const id = String(model.modelID || "").trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    models.push({
      id,
      name: model.name || id,
      providerID: model.providerID || parsed.defaultProvider,
      isFree: model.isFree,
      contextLength: Number.isFinite(model.contextLength) ? Math.max(0, model.contextLength) : 0,
      outputLimit: Number.isFinite(model.outputLimit) ? Math.max(0, model.outputLimit) : 0,
      toolCalling: model.toolCalling === true,
      reasoning: model.reasoning === true,
      image: model.image === true,
    });
    if (models.length >= OPENCODE_CATALOG_MAX_MODELS) break;
  }
  if (models.length === 0) return null;
  return { fetchedAt: new Date(now).toISOString(), url, models };
}

export function readOpencodeCatalogCache(): OpencodeCatalogSnapshot | null {
  const cached = globalStore[GLOBAL_KEY];
  if (cached) return cached;
  try {
    const raw = fs.readFileSync(opencodeCatalogCachePath(), "utf8");
    const snapshot = normalizeSnapshot(JSON.parse(raw));
    if (snapshot) globalStore[GLOBAL_KEY] = snapshot;
    return snapshot;
  } catch {
    return null;
  }
}

function writeOpencodeCatalogCache(snapshot: OpencodeCatalogSnapshot): void {
  globalStore[GLOBAL_KEY] = snapshot;
  try {
    const file = opencodeCatalogCachePath();
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(snapshot), "utf8");
  } catch {
    /* memory snapshot is still usable */
  }
  // The unified /v1/models base is memoized; make the next read rebuild with
  // the fresh catalog instead of waiting for its response TTL.
  invalidateModelCatalogCache();
}

export function clearOpencodeCatalogCacheForTests(): void {
  globalStore[GLOBAL_KEY] = null;
}

export function isOpencodeCatalogFresh(
  snapshot: OpencodeCatalogSnapshot | null,
  now: number = Date.now()
): boolean {
  if (!snapshot || snapshot.models.length === 0) return false;
  const at = Date.parse(snapshot.fetchedAt);
  return Number.isFinite(at) && now - at < OPENCODE_CATALOG_TTL_MS;
}

export async function fetchOpencodeCatalog(options: {
  url?: string;
  signal?: AbortSignal | null;
  timeoutMs?: number;
  now?: number;
} = {}): Promise<OpencodeCatalogSnapshot | null> {
  let url = options.url;
  if (!url) {
    const settings = await readOpencodeServerSettings();
    url = resolveOpencodeServerUrl(settings);
  }
  const base = url.replace(/\/+$/, "");
  const timeout = AbortSignal.timeout(options.timeoutMs ?? 5_000);
  const signal = options.signal ? AbortSignal.any([options.signal, timeout]) : timeout;
  const response = await fetch(`${base}/config/providers`, {
    method: "GET",
    headers: { accept: "application/json", ...getOpencodeAuthHeaders() },
    signal,
  });
  if (!response.ok) {
    await response.body?.cancel().catch(() => {});
    throw new Error(`opencode catalog request failed (${response.status})`);
  }
  const payload = (await response.json()) as CatalogPayload;
  const snapshot = buildOpencodeCatalogSnapshot(payload, base, options.now ?? Date.now());
  if (!snapshot) throw new Error("opencode catalog returned no models");
  writeOpencodeCatalogCache(snapshot);
  return snapshot;
}

/**
 * Returns the cached catalog (refreshing when stale or forced). A failed
 * refresh keeps and returns the previous snapshot when one exists.
 */
export async function getOpencodeCatalog(options: {
  force?: boolean;
  signal?: AbortSignal | null;
  timeoutMs?: number;
  now?: number;
} = {}): Promise<OpencodeCatalogSnapshot | null> {
  const cached = readOpencodeCatalogCache();
  if (!options.force && isOpencodeCatalogFresh(cached, options.now)) return cached;
  try {
    return await fetchOpencodeCatalog(options);
  } catch {
    return cached;
  }
}
