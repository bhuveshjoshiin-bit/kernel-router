/**
 * Bundler capability helpers for Next.js dev/build launchers.
 *
 * Next 16 defaults to Turbopack, which requires a native `@next/swc-*` package.
 * Those binaries exist only for the platforms published by Next; on other
 * targets (notably Android/Termux) Next loads the WebAssembly SWC fallback and
 * Turbopack fails at startup. Bun has the same limitation. Callers use these
 * helpers to select Webpack automatically while keeping the explicit
 * `OMNIROUTE_USE_TURBOPACK=0` escape hatch.
 */

export const TURBOPACK_NATIVE_TARGETS = Object.freeze([
  "darwin-arm64",
  "darwin-x64",
  "linux-arm64",
  "linux-x64",
  "win32-arm64",
  "win32-x64",
]);

const TURBOPACK_NATIVE_TARGET_SET = new Set(TURBOPACK_NATIVE_TARGETS);

export function isTurbopackNativeSupported(options = {}) {
  const platform = options.platform ?? process.platform;
  const arch = options.arch ?? process.arch;
  const versions = options.versions ?? process.versions;
  if (versions?.bun) return false;
  return TURBOPACK_NATIVE_TARGET_SET.has(`${platform}-${arch}`);
}

export function shouldUseTurbopackDev(env = process.env, runtime = {}) {
  if (env.OMNIROUTE_USE_TURBOPACK === "0") return false;
  return isTurbopackNativeSupported(runtime);
}

/**
 * Android/Termux commonly ships a low inotify watch limit. Chokidar (used by
 * fumadocs-mdx's dev watcher) watches the entire docs tree, including the
 * generated docs/i18n mirrors, and aborts with ENOSPC. Fall back to polling on
 * Android unless the operator explicitly sets CHOKIDAR_USEPOLLING.
 */
export function shouldForceChokidarPolling(env = process.env, runtime = {}) {
  const platform = runtime.platform ?? process.platform;
  if (platform !== "android") return false;
  const override = env.CHOKIDAR_USEPOLLING;
  return override === undefined || override === "";
}

/**
 * Dev Webpack's default eval-source-map plugin and persistent filesystem cache
 * roughly double the memory needed for the first instrumentation compile. On
 * Android/Termux that pushes the process past the device's available RAM, so
 * use a lean dev compile there (and whenever OMNIROUTE_LOW_MEMORY_DEV=1 is set).
 * OMNIROUTE_LOW_MEMORY_DEV=0 opts out.
 */
export function shouldUseLowMemoryDevConfig(env = process.env, runtime = {}) {
  const override = env.OMNIROUTE_LOW_MEMORY_DEV;
  if (override === "0") return false;
  if (override === "1") return true;
  const platform = runtime.platform ?? process.platform;
  return platform === "android";
}
