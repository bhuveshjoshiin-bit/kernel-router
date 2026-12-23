/**
 * KernelRouter desktop builds must never auto-update from the upstream
 * OmniRoute release feed: that would silently replace the app with a different
 * product. A release maintainer can add their own `build.publish` target when
 * they have a release repository.
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

test("KernelRouter desktop metadata targets KernelRouter", () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(repoRoot, "electron/package.json"), "utf8"));
  assert.equal(pkg.name, "kernelrouter-desktop");
  assert.equal(pkg.description, "KernelRouter Desktop Application by Y#U");
  assert.equal(pkg.build.productName, "KernelRouter");
  assert.equal(pkg.build.appId, "com.kernelrouter.desktop");
  assert.equal(pkg.build.appx.applicationId, "KernelRouter");
  assert.equal(pkg.build.appx.displayName, "KernelRouter");
});

test("KernelRouter desktop does not inherit the upstream OmniRoute auto-update feed", () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(repoRoot, "electron/package.json"), "utf8"));
  assert.equal(pkg.build.publish, undefined);
  assert.notDeepEqual(pkg.build.publish, {
    provider: "github",
    owner: "cheaper-inference",
    repo: "OmniRoute",
  });
});
