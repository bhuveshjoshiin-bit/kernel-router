import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import PROVIDERS from "../../src/lib/oauth/providers/index.ts";
import { OAUTH_TEST_CONFIG } from "../../src/app/api/providers/[id]/test/oauthTestConfig.ts";
import { connectionMatchesProviderCard } from "../../src/app/(dashboard)/dashboard/providers/providerPageUtils.ts";
import { supportsTokenRefresh } from "../../open-sse/services/tokenRefresh.ts";

const repoFile = (rel: string) =>
  readFileSync(fileURLToPath(new URL(`../../${rel}`, import.meta.url)), "utf8");

test("freebuff is not registered as an OAuth device-code flow", () => {
  assert.equal((PROVIDERS as Record<string, unknown>).freebuff, undefined);
  const route = repoFile("src/app/api/oauth/[provider]/[action]/route.ts");
  const noPkce = route.match(/NO_PKCE_DEVICE_CODE_PROVIDERS = new Set\(\[([\s\S]*?)\]\)/);
  assert.ok(noPkce, "NO_PKCE_DEVICE_CODE_PROVIDERS must exist");
  assert.doesNotMatch(noPkce[1], /"freebuff"/);
  const modal = repoFile("src/shared/components/OAuthModal.tsx");
  const device = modal.match(/DEVICE_CODE_PROVIDERS = new Set\(\[([\s\S]*?)\]\)/);
  assert.ok(device, "DEVICE_CODE_PROVIDERS must exist");
  assert.doesNotMatch(device[1], /"freebuff"/);
});

test("legacy freebuff connections keep a presence-only connection test and no refresh path", () => {
  assert.equal(supportsTokenRefresh("freebuff"), false);
  assert.deepEqual(OAUTH_TEST_CONFIG.freebuff, { checkExpiry: true, refreshable: false });
});

test("freebuff API-key card matches the official Developer API connection type", () => {
  assert.equal(
    connectionMatchesProviderCard(
      { provider: "freebuff", authType: "apikey" },
      "freebuff",
      "apikey"
    ),
    true
  );
  assert.equal(
    connectionMatchesProviderCard({ provider: "freebuff", authType: "oauth" }, "freebuff", "apikey"),
    false
  );
});
