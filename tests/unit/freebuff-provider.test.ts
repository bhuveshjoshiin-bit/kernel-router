import test from "node:test";
import assert from "node:assert/strict";

import {
  FreebuffExecutor,
  clearFreebuffCatalogCache,
  FREEBUFF_CATALOG_URL,
  FREEBUFF_COMPLETIONS_URL,
  FREEBUFF_SESSION_TOKEN_MESSAGE,
} from "../../open-sse/executors/freebuff.ts";
import type { ExecuteInput } from "../../open-sse/executors/base.ts";
import { freebuffProvider } from "../../open-sse/config/providers/registry/freebuff/index.ts";
import { APIKEY_PROVIDERS_GATEWAYS } from "../../src/shared/constants/providers/apikey/gateways.ts";
import { OAUTH_PROVIDERS } from "../../src/shared/constants/providers/oauth.ts";
import { supportsDualAuthProvider } from "../../src/shared/constants/providers.ts";
import { validateFreebuffProvider } from "../../src/lib/providers/validation.ts";

type FetchCall = { url: string; method: string; headers: Record<string, string>; body: string };

function stubFetch(handler: (call: FetchCall) => Response) {
  const originalFetch = globalThis.fetch;
  const calls: FetchCall[] = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const headers: Record<string, string> = {};
    new Headers((init.headers as HeadersInit) || undefined).forEach((value, key) => {
      headers[key.toLowerCase()] = value;
    });
    const call: FetchCall = {
      url: String(input instanceof Request ? input.url : input),
      method: String(init.method || "GET").toUpperCase(),
      headers,
      body: typeof init.body === "string" ? init.body : "",
    };
    calls.push(call);
    return handler(call);
  }) as typeof fetch;
  return {
    calls,
    restore: () => {
      globalThis.fetch = originalFetch;
      clearFreebuffCatalogCache();
    },
  };
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });

test("FreebuffExecutor: constructor initializes provider name correctly", () => {
  const executor = new FreebuffExecutor();
  assert.equal(executor.getProvider(), "freebuff");
});

test("FreebuffExecutor: returns 401 when credentials are missing", async () => {
  const executor = new FreebuffExecutor();
  const res = await executor.execute({
    model: "deepseek-v4-flash",
    body: { messages: [{ role: "user", content: "hello" }] },
    stream: false,
    credentials: { apiKey: "" },
  } as unknown as ExecuteInput);

  assert.equal(res.response.status, 401);
  const data = (await res.response.json()) as { error: { message: string } };
  assert.match(data.error.message, /Developer API key required/i);
});

test("FreebuffExecutor: refuses a CLI/Desktop UUID session token locally without any request", async () => {
  const stub = stubFetch(() => {
    throw new Error("session tokens must never reach the upstream");
  });
  try {
    const executor = new FreebuffExecutor();
    const { response } = await executor.execute({
      model: "deepseek-v4-flash",
      body: { messages: [{ role: "user", content: "hello" }] },
      stream: false,
      credentials: { accessToken: "038fcdf9-1234-4abc-8def-0123456789ab" },
    } as unknown as ExecuteInput);
    assert.equal(response.status, 401);
    const data = (await response.json()) as { error: { message: string; code: string } };
    assert.equal(data.error.code, "freebuff_session_token");
    assert.equal(data.error.message, FREEBUFF_SESSION_TOKEN_MESSAGE);
    assert.match(data.error.message, /freebuff\.com\/account\/api/);
    assert.equal(stub.calls.length, 0);
  } finally {
    stub.restore();
  }
});

test("FreebuffExecutor: uses the official paid Developer API with truthful headers", async () => {
  const stub = stubFetch(() =>
    json({
      id: "chatcmpl-1",
      object: "chat.completion",
      created: 1,
      model: "deepseek-v4-flash",
      choices: [{ index: 0, message: { role: "assistant", content: "hello" } }],
    })
  );
  try {
    const executor = new FreebuffExecutor();
    const { response } = await executor.execute({
      model: "deepseek-v4-flash",
      body: { messages: [{ role: "user", content: "hello" }] },
      stream: false,
      credentials: { apiKey: "fb_live_developer_key" },
    } as unknown as ExecuteInput);
    assert.equal(response.status, 200);
    assert.equal(stub.calls.length, 1);
    const [call] = stub.calls;
    assert.equal(call.url, FREEBUFF_COMPLETIONS_URL);
    assert.equal(call.method, "POST");
    assert.equal(call.headers.authorization, "Bearer fb_live_developer_key");
    assert.equal(call.headers["x-freebuff-sse-gzip-recovery"], undefined);
    assert.equal(call.headers["x-freebuff-instance-id"], undefined);
    assert.equal(call.headers["x-codebuff-run-id"], undefined);
    const body = JSON.parse(call.body);
    assert.equal(body.model, "deepseek-v4-flash");
    assert.equal(body.stream, false);
    assert.equal(body.codebuff_metadata, undefined);
    assert.deepEqual(body.messages, [{ role: "user", content: "hello" }]);
  } finally {
    stub.restore();
  }
});

test("FreebuffExecutor: replays a non-streaming catalog model as SSE when stream is requested", async () => {
  const stub = stubFetch((call) => {
    if (call.url === FREEBUFF_CATALOG_URL) {
      return json({
        object: "list",
        data: [
          {
            id: "deepseek-v4-flash",
            capabilities: { chat: true, streaming: false, toolCalls: false },
          },
        ],
      });
    }
    return json({
      id: "chatcmpl-stream-replay",
      object: "chat.completion",
      created: 1,
      model: "deepseek-v4-flash",
      choices: [
        {
          index: 0,
          message: { role: "assistant", content: "replayed hello" },
          finish_reason: "stop",
        },
      ],
      usage: { prompt_tokens: 1, completion_tokens: 2, total_tokens: 3 },
    });
  });
  try {
    const executor = new FreebuffExecutor();
    const { response } = await executor.execute({
      model: "deepseek-v4-flash",
      body: {
        messages: [{ role: "user", content: "hello" }],
        stream_options: { include_usage: true },
      },
      stream: true,
      credentials: { apiKey: "fb_live_developer_key" },
    } as unknown as ExecuteInput);
    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-type") || "", /text\/event-stream/);
    const sse = await response.text();
    assert.match(sse, /"content":"replayed hello"/);
    assert.match(sse, /data: \[DONE\]/);
    const completion = stub.calls.find((call) => call.url === FREEBUFF_COMPLETIONS_URL);
    assert.ok(completion);
    const body = JSON.parse(completion.body);
    assert.equal(body.stream, false);
    assert.equal(body.stream_options, undefined);
  } finally {
    stub.restore();
  }
});

test("FreebuffExecutor: keeps upstream streaming for a catalog streaming model", async () => {
  const stub = stubFetch((call) => {
    if (call.url === FREEBUFF_CATALOG_URL) {
      return json({
        data: [
          {
            id: "deepseek-v4.1-flash",
            capabilities: { chat: true, streaming: true, toolCalls: true },
          },
        ],
      });
    }
    return new Response('data: {"choices":[{"delta":{"content":"live"}}]}\n\ndata: [DONE]\n\n', {
      status: 200,
      headers: { "content-type": "text/event-stream" },
    });
  });
  try {
    const executor = new FreebuffExecutor();
    const { response } = await executor.execute({
      model: "deepseek-v4.1-flash",
      body: { messages: [{ role: "user", content: "hello" }] },
      stream: true,
      credentials: { apiKey: "fb_live_developer_key" },
    } as unknown as ExecuteInput);
    assert.equal(response.status, 200);
    assert.match(await response.text(), /"content":"live"/);
    const completion = stub.calls.find((call) => call.url === FREEBUFF_COMPLETIONS_URL);
    assert.ok(completion);
    assert.equal(JSON.parse(completion.body).stream, true);
  } finally {
    stub.restore();
  }
});

test("freebuffProvider: registry points at the official paid Developer API catalog", () => {
  assert.equal(freebuffProvider.id, "freebuff");
  assert.equal(freebuffProvider.format, "openai");
  assert.equal(freebuffProvider.executor, "freebuff");
  assert.equal(freebuffProvider.baseUrl, "https://freebuff.com/api/v1/paid");
  assert.equal(freebuffProvider.modelsUrl, "https://freebuff.com/api/v1/paid/models");
  assert.ok(Array.isArray(freebuffProvider.models));
  assert.ok(freebuffProvider.models.length >= 8);
  assert.ok(
    freebuffProvider.models.some((m) => m.id === "deepseek-v4.1-flash" && m.toolCalling === true)
  );
  assert.equal(
    freebuffProvider.models.some((m) => m.id.includes("/")),
    false,
    "paid catalog ids are unprefixed"
  );
});

test("freebuff is an API-key-only provider with the official-client risk notice", async () => {
  const gateway = (APIKEY_PROVIDERS_GATEWAYS as Record<string, Record<string, unknown>>).freebuff;
  assert.ok(gateway, "freebuff must exist in the API-key gateways catalog");
  assert.equal(gateway.subscriptionRisk, true);
  assert.equal(gateway.riskNoticeVariant, "official-client-only");
  assert.ok(
    (OAUTH_PROVIDERS as Record<string, unknown>).freebuff === undefined,
    "freebuff must not be an OAuth card"
  );
  assert.equal(supportsDualAuthProvider("freebuff"), false);
});

test("validateFreebuffProvider: local checks reject empty and UUID tokens without network", async () => {
  const originalFetch = globalThis.fetch;
  let fetched = false;
  globalThis.fetch = (async () => {
    fetched = true;
    throw new Error("must not be called");
  }) as typeof fetch;
  try {
    const empty = await validateFreebuffProvider({ apiKey: "" });
    assert.equal(empty.valid, false);
    assert.match(empty.error || "", /Developer API key required/i);

    const uuid = await validateFreebuffProvider({
      apiKey: "038fcdf9-1234-4abc-8def-0123456789ab",
    });
    assert.equal(uuid.valid, false);
    assert.equal(uuid.error, FREEBUFF_SESSION_TOKEN_MESSAGE);
    assert.equal(fetched, false);

    const developerKey = await validateFreebuffProvider({ apiKey: "fb_live_developer_key" });
    assert.deepEqual(developerKey, { valid: true, error: null });
    assert.equal(fetched, false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
