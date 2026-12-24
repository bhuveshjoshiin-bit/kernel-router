/**
 * Hermetic end-to-end contract test for Freebuff through the official paid
 * Developer API. Drives the real production chat pipeline up to fetch().
 */
import assert from "node:assert/strict";
import test from "node:test";

import { createChatPipelineHarness } from "../integration/_chatPipelineHarness.ts";

const harness = await createChatPipelineHarness("freebuff-oauth-flow");
const { buildRequest, handleChat, resetStorage, settingsDb } = harness;
const providersDb = await import("../../src/lib/db/providers.ts");
const {
  FREEBUFF_COMPLETIONS_URL,
  FREEBUFF_SESSION_TOKEN_MESSAGE,
  clearFreebuffCatalogCache,
} = await import("../../open-sse/executors/freebuff.ts");

const AUTH_TOKEN = "fb_live_paid_developer_key";
const SESSION_UUID = "038fcdf9-1234-4abc-8def-0123456789ab";

type Call = { url: string; method: string; headers: Record<string, string>; body: string };
type Handler = (call: Call) => Response | Promise<Response>;

function stubFetch(handler: Handler) {
  const calls: Call[] = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const request = input instanceof Request ? input : null;
    const headers: Record<string, string> = {};
    new Headers((init.headers as HeadersInit) || request?.headers).forEach((value, key) => {
      headers[key.toLowerCase()] = value;
    });
    const call: Call = {
      url: String(request ? request.url : input),
      method: String(init.method || request?.method || "GET").toUpperCase(),
      headers,
      body: typeof init.body === "string" ? init.body : "",
    };
    calls.push(call);
    return handler(call);
  }) as typeof fetch;
  return calls;
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

const freebuffConnections = () => providersDb.getProviderConnections({ provider: "freebuff" });

const originalFetch = globalThis.fetch;
const originalConsoleError = console.error;

test.beforeEach(async () => {
  await resetStorage();
  await settingsDb.updateSettings({ requireLogin: false });
  clearFreebuffCatalogCache();
  console.error = () => {};
});

test.afterEach(() => {
  globalThis.fetch = originalFetch;
  clearFreebuffCatalogCache();
  console.error = originalConsoleError;
});

test.after(async () => {
  await harness.cleanup();
});

test("chat through freebuff/<model> uses the paid Developer API key and endpoint", async () => {
  const connection = await providersDb.createProviderConnection({
    provider: "freebuff",
    authType: "apikey",
    name: "freebuff-developer-key",
    apiKey: AUTH_TOKEN,
    isActive: true,
    testStatus: "active",
  });
  assert.ok(connection && typeof connection.id === "string");

  const calls = stubFetch((call) => {
    if (call.url === FREEBUFF_COMPLETIONS_URL) {
      return json({
        id: "chatcmpl-e2e",
        object: "chat.completion",
        created: 1,
        model: "deepseek-v4-flash",
        choices: [{ index: 0, message: { role: "assistant", content: "hello from paid API" } }],
        usage: { prompt_tokens: 3, completion_tokens: 4, total_tokens: 7 },
      });
    }
    throw new Error(`Unexpected external fetch: ${call.url}`);
  });

  const response = await handleChat(
    buildRequest({
      body: {
        model: "freebuff/deepseek-v4-flash",
        stream: false,
        messages: [{ role: "user", content: "say hello" }],
      },
    })
  );
  const payload = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };

  assert.equal(response.status, 200);
  assert.equal(payload.choices?.[0]?.message?.content, "hello from paid API");
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, FREEBUFF_COMPLETIONS_URL);
  assert.equal(calls[0].headers.authorization, `Bearer ${AUTH_TOKEN}`);
  const upstreamBody = JSON.parse(calls[0].body);
  assert.equal(upstreamBody.model, "deepseek-v4-flash");
  assert.equal(upstreamBody.stream, false);
  assert.equal(upstreamBody.codebuff_metadata, undefined);
  assert.equal((await freebuffConnections()).length, 1, "no duplicate connection is created");
});

test("a legacy UUID session-token connection is refused locally without upstream calls", async () => {
  await providersDb.createProviderConnection({
    provider: "freebuff",
    authType: "apikey",
    name: "legacy-session-token",
    apiKey: SESSION_UUID,
    isActive: true,
    testStatus: "active",
  });
  const calls = stubFetch(() => {
    throw new Error("session-token requests must not reach any upstream");
  });

  const response = await handleChat(
    buildRequest({
      body: {
        model: "freebuff/deepseek-v4-flash",
        stream: false,
        messages: [{ role: "user", content: "hi" }],
      },
    })
  );
  const text = await response.text();
  assert.ok(response.status >= 400, `expected error status, got ${response.status}`);
  assert.match(text, /session token/i);
  assert.ok(text.includes(FREEBUFF_SESSION_TOKEN_MESSAGE));
  assert.equal(calls.length, 0);
});
