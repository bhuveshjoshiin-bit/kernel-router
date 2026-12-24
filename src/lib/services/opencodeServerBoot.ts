/**
 * Lifecycle-only boot bootstrap for the local OpenCode server.
 *
 * Imported dynamically by `src/instrumentation-node.ts` as an optional boot
 * subsystem. This is the only non-route module allowed to reach the launcher
 * (which owns child_process): the request-path executor and /v1 routes never
 * import this file. The launcher's local-only route guard remains unchanged.
 *
 * On boot we:
 *   1. start (or confirm) the private `opencode serve` process;
 *   2. fetch its `/config/providers` catalog and persist the compact snapshot;
 *   3. warm public provider catalogs that need no credential (Freebuff paid).
 *
 * Every step is best-effort and bounded; a missing binary or unreachable server
 * logs one warning and leaves the rest of KernelRoute usable.
 */
import { startOpencodeServer } from "@omniroute/open-sse/services/opencodeServerLauncher.ts";

import { getOpencodeCatalog } from "@/lib/providers/opencodeCatalog";

export type OpencodeBootResult = {
  autoStartDisabled: boolean;
  started: boolean;
  running: boolean;
  catalogModels: number;
  freebuffCatalogModels: number;
};

type BootLogger = Pick<Console, "log" | "warn">;

function isAutostartDisabled(env: NodeJS.ProcessEnv): boolean {
  const value = String(env.OMNIROUTE_OPENCODE_SERVER_AUTOSTART || "")
    .trim()
    .toLowerCase();
  return value === "0" || value === "false" || value === "off" || value === "no";
}

export async function bootstrapOpencodeServerAtBoot(
  options: { env?: NodeJS.ProcessEnv; log?: BootLogger } = {}
): Promise<OpencodeBootResult> {
  const env = options.env ?? process.env;
  const log = options.log ?? console;
  const autoStartDisabled = isAutostartDisabled(env);

  let started = false;
  let running = false;
  if (autoStartDisabled) {
    log.log("[STARTUP] OpenCode server auto-start disabled by OMNIROUTE_OPENCODE_SERVER_AUTOSTART");
  } else {
    try {
      const status = await startOpencodeServer();
      running = status.running;
      started = status.running;
      log.log(
        `[STARTUP] OpenCode server ${status.running ? "ready" : "not running"} at ${status.url}` +
          (status.version ? ` (v${status.version})` : "") +
          (status.managed && status.pid ? ` pid=${status.pid}` : "")
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      log.warn(`[STARTUP] OpenCode server auto-start failed (non-fatal): ${msg}`);
    }
  }

  let catalogModels = 0;
  let freebuffCatalogModels = 0;
  if (running) {
    try {
      const snapshot = await getOpencodeCatalog({ force: true, timeoutMs: 15_000 });
      catalogModels = snapshot?.models.length ?? 0;
      if (catalogModels > 0) {
        log.log(
          `[STARTUP] OpenCode model catalog fetched: ${catalogModels} model(s) from ${snapshot?.url ?? "server"}`
        );
      } else {
        log.warn("[STARTUP] OpenCode model catalog fetch returned no models (non-fatal)");
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      log.warn(`[STARTUP] OpenCode model catalog fetch failed (non-fatal): ${msg}`);
    }
  }

  try {
    const { prefetchFreebuffCatalog } = await import("@omniroute/open-sse/executors/freebuff.ts");
    freebuffCatalogModels = await prefetchFreebuffCatalog(AbortSignal.timeout(8_000));
    if (freebuffCatalogModels > 0) {
      log.log(
        `[STARTUP] Freebuff paid model catalog fetched: ${freebuffCatalogModels} model(s)`
      );
    }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    log.warn(`[STARTUP] Freebuff catalog prefetch failed (non-fatal): ${msg}`);
  }

  return { autoStartDisabled, started, running, catalogModels, freebuffCatalogModels };
}
