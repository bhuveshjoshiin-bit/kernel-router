import assert from "node:assert/strict";
import test from "node:test";

import {
  isTurbopackNativeSupported,
  shouldForceChokidarPolling,
  shouldUseLowMemoryDevConfig,
  shouldUseTurbopackDev,
} from "../../scripts/dev/nextBundlerSupport.mjs";
import { resolveNextBuildBundlerFlag } from "../../scripts/build/build-next-isolated.mjs";

test("Turbopack native support is disabled on Android/Termux and Bun", () => {
  assert.equal(isTurbopackNativeSupported({ platform: "android", arch: "arm64", versions: {} }), false);
  assert.equal(isTurbopackNativeSupported({ platform: "linux", arch: "x64", versions: { bun: "1.3.0" } }), false);
  assert.equal(shouldUseTurbopackDev({}, { platform: "android", arch: "arm64", versions: {} }), false);
  assert.equal(shouldUseTurbopackDev({ OMNIROUTE_USE_TURBOPACK: "1" }, { platform: "android", arch: "arm64", versions: {} }), false);
});

test("Turbopack remains the default on supported platforms and can be disabled", () => {
  for (const [platform, arch] of [
    ["linux", "x64"],
    ["linux", "arm64"],
    ["darwin", "arm64"],
    ["darwin", "x64"],
    ["win32", "x64"],
    ["win32", "arm64"],
  ]) {
    assert.equal(
      shouldUseTurbopackDev({}, { platform, arch, versions: {} }),
      true,
      `${platform}/${arch}`
    );
  }
  assert.equal(
    shouldUseTurbopackDev({ OMNIROUTE_USE_TURBOPACK: "0" }, { platform: "linux", arch: "x64", versions: {} }),
    false
  );
});

test("Chokidar polling fallback applies only to Android unless explicitly overridden", () => {
  const android = { platform: "android", arch: "arm64", versions: {} };
  assert.equal(shouldForceChokidarPolling({}, android), true);
  assert.equal(shouldForceChokidarPolling({ CHOKIDAR_USEPOLLING: "false" }, android), false);
  assert.equal(shouldForceChokidarPolling({ CHOKIDAR_USEPOLLING: "1" }, android), false);
  assert.equal(
    shouldForceChokidarPolling({}, { platform: "linux", arch: "x64", versions: {} }),
    false
  );
});

test("low-memory dev config defaults on for Android and honors explicit override", () => {
  const android = { platform: "android", arch: "arm64", versions: {} };
  assert.equal(shouldUseLowMemoryDevConfig({}, android), true);
  assert.equal(shouldUseLowMemoryDevConfig({ OMNIROUTE_LOW_MEMORY_DEV: "0" }, android), false);
  assert.equal(
    shouldUseLowMemoryDevConfig({}, { platform: "linux", arch: "x64", versions: {} }),
    false
  );
  assert.equal(
    shouldUseLowMemoryDevConfig(
      { OMNIROUTE_LOW_MEMORY_DEV: "1" },
      { platform: "linux", arch: "x64", versions: {} }
    ),
    true
  );
});

test("production build bundler flag falls back to webpack on Android even with 32 GiB RAM", () => {
  const runtime = { platform: "android", arch: "arm64", versions: {} };
  assert.equal(
    resolveNextBuildBundlerFlag({ OMNIROUTE_USE_TURBOPACK: "1" }, 32 * 1024 ** 3, runtime),
    "--webpack"
  );
  assert.equal(
    resolveNextBuildBundlerFlag({}, 32 * 1024 ** 3, runtime),
    "--webpack"
  );
  assert.equal(
    resolveNextBuildBundlerFlag({}, 32 * 1024 ** 3, {
      platform: "linux",
      arch: "x64",
      versions: {},
    }),
    "--turbopack"
  );
});
