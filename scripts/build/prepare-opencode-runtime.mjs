#!/usr/bin/env node
/**
 * Download, SHA-256 verify and stage KernelRouter's private OpenCode v1.19.6
 * runtime into `.build/opencode-runtime/<version>` so Electron's
 * `extraResources` bundles it in desktop installers.
 *
 * Usage:
 *   node scripts/build/prepare-opencode-runtime.mjs
 *   node scripts/build/prepare-opencode-runtime.mjs --platform win32 --arch x64
 *   node scripts/build/prepare-opencode-runtime.mjs --optional
 *
 * Only the requested platform/arch asset is downloaded (never all ~200MB
 * platform packages) and Android/Termux is explicitly rejected.
 */
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const runtime = require("../../electron/lib/opencodeRuntime.js");

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");

function parseArgs(argv) {
  const args = { outputRoot: join(ROOT, ".build", "opencode-runtime"), optional: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--platform" && argv[i + 1]) args.platform = argv[++i];
    else if (arg === "--arch" && argv[i + 1]) args.arch = argv[++i];
    else if (arg === "--output" && argv[i + 1]) args.outputRoot = resolve(argv[++i]);
    else if (arg === "--optional") args.optional = true;
    else if (arg === "--help" || arg === "-h") args.help = true;
  }
  return args;
}

const args = parseArgs(process.argv.slice(2));
if (args.help) {
  console.log(
    "Usage: node scripts/build/prepare-opencode-runtime.mjs [--platform P] [--arch A] [--output DIR] [--optional]"
  );
  process.exit(0);
}

const platform = args.platform || process.platform;
const arch = args.arch || process.arch;

if (platform === "android" || platform === "freebsd") {
  console.error(
    `[opencode] private runtime is not supported on ${platform} (Android/Termux never downloads or runs OpenCode).`
  );
  process.exit(args.optional ? 0 : 1);
}

try {
  const result = await runtime.prepareBundledRuntime({
    outputRoot: args.outputRoot,
    platform,
    arch,
    log: (line) => console.log(line),
  });
  console.log(
    result.skipped
      ? `[opencode] bundled runtime already staged: ${result.binaryPath}`
      : `[opencode] bundled runtime staged: ${result.binaryPath}`
  );
} catch (error) {
  console.error(`[opencode] ${error instanceof Error ? error.message : String(error)}`);
  if (!args.optional) process.exitCode = 1;
}
