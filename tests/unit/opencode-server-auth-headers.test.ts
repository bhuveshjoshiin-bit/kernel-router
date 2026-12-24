import { test } from "node:test";
import assert from "node:assert/strict";

import {
  getOpencodeAuthHeaders,
  probeOpencodeServerHealth,
} from "@omniroute/open-sse/services/opencodeServerEndpoint";

test("getOpencodeAuthHeaders builds Basic auth from the server password env", () => {
  assert.deepEqual(getOpencodeAuthHeaders({ OPENCODE_SERVER_PASSWORD: "secret" }), {
    Authorization: `Basic ${Buffer.from("opencode:secret").toString("base64")}`,
  });
  assert.deepEqual(getOpencodeAuthHeaders({ OPENCODE_PASSWORD: "legacy" }), {
    Authorization: `Basic ${Buffer.from("opencode:legacy").toString("base64")}`,
  });
  assert.deepEqual(getOpencodeAuthHeaders({}), {});
});

test("probeOpencodeServerHealth sends auth headers to a password-protected server", async () => {
  const originalFetch = globalThis.fetch;
  const previousServerPassword = process.env.OPENCODE_SERVER_PASSWORD;
  const previousPassword = process.env.OPENCODE_PASSWORD;
  process.env.OPENCODE_SERVER_PASSWORD = "secret";
  delete process.env.OPENCODE_PASSWORD;
  let seenHeaders: HeadersInit | undefined;
  globalThis.fetch = ((_url: string | URL | Request, init?: RequestInit) => {
    seenHeaders = init?.headers;
    return Promise.resolve(
      new Response(JSON.stringify({ healthy: true, version: "1.19.6" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      })
    );
  }) as typeof fetch;
  try {
    const health = await probeOpencodeServerHealth("http://127.0.0.1:4096");
    assert.equal(health?.healthy, true);
    assert.equal(health?.apiMajor, 1);
    assert.equal(
      new Headers(seenHeaders).get("authorization"),
      `Basic ${Buffer.from("opencode:secret").toString("base64")}`
    );
  } finally {
    globalThis.fetch = originalFetch;
    if (previousServerPassword === undefined) delete process.env.OPENCODE_SERVER_PASSWORD;
    else process.env.OPENCODE_SERVER_PASSWORD = previousServerPassword;
    if (previousPassword === undefined) delete process.env.OPENCODE_PASSWORD;
    else process.env.OPENCODE_PASSWORD = previousPassword;
  }
});
