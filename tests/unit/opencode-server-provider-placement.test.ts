import assert from "node:assert/strict";
import test from "node:test";

import { LOCAL_PROVIDERS } from "../../src/shared/constants/providers/local.ts";
import { NOAUTH_PROVIDERS } from "../../src/shared/constants/providers/noauth.ts";
import { isSelfHostedChatProvider } from "../../src/shared/constants/providers.ts";
import { resolveStaticProviderCatalogEntry } from "../../src/lib/providers/catalog.ts";
import { REGISTRY } from "../../open-sse/config/providerRegistry.ts";

test("opencode-server lives in the dashboard No Auth section without an API key", () => {
  const entry = (NOAUTH_PROVIDERS as Record<string, Record<string, unknown>>)["opencode-server"];
  assert.ok(entry, "opencode-server must be registered in NOAUTH_PROVIDERS");
  assert.equal(entry.noAuth, true);
  assert.equal(entry.alias, "ocs");
  assert.equal(entry.name, "OpenCode CLI Server");
  assert.equal("opencode-server" in LOCAL_PROVIDERS, false);
  assert.equal(isSelfHostedChatProvider("opencode-server"), true);

  const catalog = resolveStaticProviderCatalogEntry("opencode-server");
  assert.equal(catalog?.category, "no-auth");
  assert.equal(catalog?.displayAuthType, "no-auth");
  assert.equal(catalog?.toggleAuthType, "no-auth");

  const registry = (REGISTRY as Record<string, Record<string, unknown>>)["opencode-server"];
  assert.equal(registry.authType, "none");
  assert.equal(registry.authHeader, "none");
});
