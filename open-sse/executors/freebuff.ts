import { BaseExecutor, type ExecuteInput } from "./base.ts";
import { PROVIDERS } from "../config/constants.ts";

export const FREEBUFF_API_BASE = "https://freebuff.com/api/v1/paid";
export const FREEBUFF_CATALOG_URL = `${FREEBUFF_API_BASE}/models`;
export const FREEBUFF_COMPLETIONS_URL = `${FREEBUFF_API_BASE}/chat/completions`;

/**
 * A Freebuff CLI/Desktop session token is a UUID. Freebuff only accepts those
 * credentials in its own interactive apps and treats third-party use as a
 * strikeable violation, so it must never be sent upstream by a proxy.
 */
export const FREEBUFF_SESSION_TOKEN_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const FREEBUFF_SESSION_TOKEN_MESSAGE =
  "This is a Freebuff session token (CLI/Desktop sign-in), not a Developer API key. " +
  "Freebuff has no supported way for another program to use that free tier. " +
  "Create a Developer API key at https://freebuff.com/account/api and replace this connection.";

const FREEBUFF_API_KEY_REQUIRED_MESSAGE =
  "Freebuff Developer API key required. Create one at https://freebuff.com/account/api.";

type FreebuffCatalogRow = { id: string; streaming: boolean; toolCalls: boolean };

const CATALOG_TTL_MS = 5 * 60 * 1000;
const catalogCache: {
  rows: Map<string, FreebuffCatalogRow> | null;
  loadedAt: number;
  inflight: Promise<Map<string, FreebuffCatalogRow>> | null;
} = { rows: null, loadedAt: 0, inflight: null };

/** Warm the public paid catalog at boot; never throws and returns the row count. */
export async function prefetchFreebuffCatalog(signal?: AbortSignal): Promise<number> {
  try {
    return (await loadCatalog(signal)).size;
  } catch {
    return 0;
  }
}

export function clearFreebuffCatalogCache(): void {
  catalogCache.rows = null;
  catalogCache.loadedAt = 0;
  catalogCache.inflight = null;
}

function parseCatalog(payload: unknown): Map<string, FreebuffCatalogRow> {
  const rows = new Map<string, FreebuffCatalogRow>();
  const items =
    payload && typeof payload === "object" && Array.isArray((payload as { data?: unknown }).data)
      ? ((payload as { data: unknown[] }).data as unknown[])
      : [];
  for (const value of items) {
    if (!value || typeof value !== "object") continue;
    const row = value as {
      id?: unknown;
      capabilities?: { streaming?: unknown; toolCalls?: unknown } | unknown;
    };
    const id = typeof row.id === "string" ? row.id.trim() : "";
    if (!id) continue;
    const capabilities =
      row.capabilities && typeof row.capabilities === "object"
        ? (row.capabilities as { streaming?: unknown; toolCalls?: unknown })
        : {};
    rows.set(id, {
      id,
      streaming: capabilities.streaming === true,
      toolCalls: capabilities.toolCalls === true,
    });
  }
  return rows;
}

async function loadCatalog(signal?: AbortSignal): Promise<Map<string, FreebuffCatalogRow>> {
  const now = Date.now();
  if (catalogCache.rows && now - catalogCache.loadedAt < CATALOG_TTL_MS) {
    return catalogCache.rows;
  }
  if (catalogCache.inflight) return catalogCache.inflight;
  const requestSignal = signal ? AbortSignal.any([signal, AbortSignal.timeout(8000)]) : AbortSignal.timeout(8000);
  catalogCache.inflight = fetch(FREEBUFF_CATALOG_URL, {
    method: "GET",
    headers: { Accept: "application/json" },
    signal: requestSignal,
  })
    .then(async (response) => {
      if (!response.ok) {
        await response.body?.cancel().catch(() => {});
        throw new Error(`Freebuff catalog request failed (${response.status})`);
      }
      const rows = parseCatalog(await response.json());
      catalogCache.rows = rows;
      catalogCache.loadedAt = Date.now();
      return rows;
    })
    .finally(() => {
      catalogCache.inflight = null;
    });
  return catalogCache.inflight;
}

function jsonError(status: number, message: string, type = "authentication_error", code?: string) {
  return new Response(
    JSON.stringify({ error: { message, type, ...(code ? { code } : {}) } }),
    { status, headers: { "Content-Type": "application/json" } }
  );
}

function buildCompletionSse(completion: Record<string, unknown>): Response | null {
  if (!Array.isArray(completion.choices)) return null;
  const choices = completion.choices as Array<Record<string, unknown>>;
  const chunks: Array<Record<string, unknown>> = [];
  for (const choice of choices) {
    const index = typeof choice.index === "number" ? choice.index : 0;
    const message =
      choice.message && typeof choice.message === "object"
        ? (choice.message as Record<string, unknown>)
        : {};
    const delta: Record<string, unknown> = { role: "assistant" };
    if (typeof message.content === "string" && message.content.length > 0) {
      delta.content = message.content;
    }
    if (typeof message.reasoning_content === "string" && message.reasoning_content.length > 0) {
      delta.reasoning_content = message.reasoning_content;
    }
    if (Array.isArray(message.tool_calls) && message.tool_calls.length > 0) {
      delta.tool_calls = message.tool_calls.map((call, callIndex) => {
        const record =
          call && typeof call === "object" ? (call as Record<string, unknown>) : {};
        const fn =
          record.function && typeof record.function === "object"
            ? (record.function as Record<string, unknown>)
            : {};
        return {
          index: callIndex,
          id: record.id,
          type: "function",
          function: { name: fn.name, arguments: fn.arguments ?? "" },
        };
      });
    }
    chunks.push({ choices: [{ index, delta, finish_reason: null }] });
    chunks.push({
      choices: [
        {
          index,
          delta: {},
          finish_reason:
            typeof choice.finish_reason === "string" && choice.finish_reason
              ? choice.finish_reason
              : "stop",
        },
      ],
    });
  }
  const finishChunk = chunks[chunks.length - 1];
  if (finishChunk && completion.usage) finishChunk.usage = completion.usage;

  const events = chunks.map(
    (chunk) =>
      `data: ${JSON.stringify({
        id: completion.id,
        object: "chat.completion.chunk",
        created: completion.created,
        model: completion.model,
        ...chunk,
      })}\n\n`
  );
  return new Response(`${events.join("")}data: [DONE]\n\n`, {
    status: 200,
    headers: { "content-type": "text/event-stream", "cache-control": "no-cache" },
  });
}

async function replayJsonCompletionAsSse(response: Response): Promise<Response> {
  const text = await response.text();
  let completion: Record<string, unknown> | null = null;
  try {
    const parsed: unknown = JSON.parse(text);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      completion = parsed as Record<string, unknown>;
    }
  } catch {
    // fall through and return the original body unchanged
  }
  if (completion) {
    const sse = buildCompletionSse(completion);
    if (sse) return sse;
  }
  return new Response(text, {
    status: response.status,
    statusText: response.statusText,
    headers: {
      "content-type": response.headers.get("content-type") ?? "application/json",
    },
  });
}

export class FreebuffExecutor extends BaseExecutor {
  constructor() {
    super("freebuff", PROVIDERS.freebuff || { format: "openai" });
  }

  override async execute(input: ExecuteInput) {
    const { model, body, stream, credentials, signal } = input;
    const token = String(credentials?.apiKey || credentials?.accessToken || "").trim();
    const payload =
      body && typeof body === "object" && !Array.isArray(body)
        ? (body as Record<string, unknown>)
        : {};

    if (!token) return { response: jsonError(401, FREEBUFF_API_KEY_REQUIRED_MESSAGE) };
    if (FREEBUFF_SESSION_TOKEN_RE.test(token)) {
      return {
        response: jsonError(
          401,
          FREEBUFF_SESSION_TOKEN_MESSAGE,
          "authentication_error",
          "freebuff_session_token"
        ),
      };
    }

    const requestedModel =
      typeof model === "string"
        ? model.replace(/^freebuff\//, "") || "deepseek-v4-flash"
        : "deepseek-v4-flash";

    let rewriteStreamToJson = false;
    if (stream === true) {
      try {
        const catalog = await loadCatalog(signal);
        const row = catalog.get(requestedModel);
        if (row && !row.streaming) rewriteStreamToJson = true;
      } catch {
        // A catalog outage must not block inference; try the proxy stream as requested.
      }
    }

    let upstreamBody: Record<string, unknown> = {
      ...(payload as Record<string, unknown>),
      model: requestedModel,
      stream: stream !== false,
    };
    if (rewriteStreamToJson) {
      upstreamBody = { ...upstreamBody, stream: false };
      delete upstreamBody.stream_options;
    }

    const response = await fetch(FREEBUFF_COMPLETIONS_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
      },
      body: JSON.stringify(upstreamBody),
      signal,
    });

    if (rewriteStreamToJson && response.ok) {
      return { response: await replayJsonCompletionAsSse(response) };
    }
    return { response };
  }
}
