/**
 * Pinned private OpenCode runtime manifest for KernelRouter Desktop.
 *
 * KernelRouter always provisions its own OpenCode v1 CLI under its data directory
 * (separate from any system OpenCode install), so two independent servers can run.
 * Downloads come only from the official GitHub release and are verified against
 * the pinned SHA-256 digest before extraction.
 */
const OPENCODE_RUNTIME_VERSION = "1.19.6";
const OPENCODE_RELEASE_TAG = `v${OPENCODE_RUNTIME_VERSION}`;
const OPENCODE_RELEASE_BASE = `https://github.com/anomalyco/opencode/releases/download/${OPENCODE_RELEASE_TAG}`;

/** @typedef {{ asset: string; archive: "tar.gz" | "zip"; sha256: string; executable: string }} OpencodeRuntimeAsset */

/** @type {Record<string, OpencodeRuntimeAsset>} */
const OPENCODE_RUNTIME_ASSETS = {
  "linux-x64": {
    asset: "opencode-linux-x64.tar.gz",
    archive: "tar.gz",
    sha256: "47734e08968b30cc22a0bffb6d9feeed76ad4aa743213a12122040392d09a057",
    executable: "opencode",
  },
  "linux-x64-musl": {
    asset: "opencode-linux-x64-musl.tar.gz",
    archive: "tar.gz",
    sha256: "2a22da39d0b69681272f4daeb51316244eda5c3d606d9e507d61bbf5c1b868a2",
    executable: "opencode",
  },
  "linux-x64-baseline": {
    asset: "opencode-linux-x64-baseline.tar.gz",
    archive: "tar.gz",
    sha256: "8443113b3f3dfebf8b0fa91c4377e5519a62b9231732d9344a5df001e4a852b3",
    executable: "opencode",
  },
  "linux-x64-baseline-musl": {
    asset: "opencode-linux-x64-baseline-musl.tar.gz",
    archive: "tar.gz",
    sha256: "bc6b0d702163d859161ee8e43ea3f16d1bd43b305ac7ce17742eb01ba72489f3",
    executable: "opencode",
  },
  "linux-arm64": {
    asset: "opencode-linux-arm64.tar.gz",
    archive: "tar.gz",
    sha256: "5b68c1f4c5e75b4134e664cc8f36d634d64208d4fcfe5bcf3b48bab699c2dbac",
    executable: "opencode",
  },
  "linux-arm64-musl": {
    asset: "opencode-linux-arm64-musl.tar.gz",
    archive: "tar.gz",
    sha256: "45407388777dfc1894591c9727c169f202ad92c75757038950630a0fbb12ca97",
    executable: "opencode",
  },
  "win32-x64": {
    asset: "opencode-windows-x64.zip",
    archive: "zip",
    sha256: "fa31c9ec0bac7611ab12699ef8e2fc4c173fb95ac977b09b189b255b8f559bcc",
    executable: "opencode.exe",
  },
  "win32-x64-baseline": {
    asset: "opencode-windows-x64-baseline.zip",
    archive: "zip",
    sha256: "d4fc63f09bd14ee2308c05d34c231a8d09c3e945fd2e86ef4ea1a41b31dd1830",
    executable: "opencode.exe",
  },
  "win32-arm64": {
    asset: "opencode-windows-arm64.zip",
    archive: "zip",
    sha256: "dc72cf0cc9d5b434607e83efc4d172b19020bbc749842681fa195a4c051a4deb",
    executable: "opencode.exe",
  },
  "darwin-arm64": {
    asset: "opencode-darwin-arm64.zip",
    archive: "zip",
    sha256: "c0be3f34dde2fdcb31b25120f303c6ed5b69b828f16e5e0fbecff21a882adda1",
    executable: "opencode",
  },
  "darwin-x64": {
    asset: "opencode-darwin-x64.zip",
    archive: "zip",
    sha256: "39aabb10005059f80f007a119a33405dcd46325300993eb6cbcc961c7243dd31",
    executable: "opencode",
  },
  "darwin-x64-baseline": {
    asset: "opencode-darwin-x64-baseline.zip",
    archive: "zip",
    sha256: "5f08d3f7d7555fdef8025f57aef89c5bc2448460827d4e225f815a308ce6976b",
    executable: "opencode",
  },
};

function isMuslLinux(env = process.env) {
  if (env.KERNELROUTER_OPENCODE_LIBC === "musl") return true;
  if (env.KERNELROUTER_OPENCODE_LIBC === "glibc") return false;
  try {
    const report = process.report && process.report.getReport ? process.report.getReport() : null;
    const header = report && report.header ? report.header : {};
    if (header.glibcVersionRuntime) return false;
    if (header.sharedObjects && header.sharedObjects.some((p) => /musl/i.test(String(p)))) {
      return true;
    }
    return require("node:fs").existsSync("/etc/alpine-release");
  } catch {
    return false;
  }
}

/**
 * Resolve the pinned release asset for a platform/arch. Returns null for
 * unsupported targets (notably Android/Termux, where KernelRouter never downloads
 * or runs OpenCode).
 */
function resolveRuntimeAsset(platform, arch, env = process.env) {
  if (!platform || platform === "android") return null;
  const variant = String(env.KERNELROUTER_OPENCODE_VARIANT || "").trim();
  const baseKey = `${platform}-${arch}`;
  const muslSuffix = platform === "linux" && isMuslLinux(env) ? "-musl" : "";
  let key = `${baseKey}${muslSuffix}`;
  if (variant === "baseline") key = `${baseKey}-baseline${muslSuffix}`;
  else if (variant === "baseline-musl") key = `${baseKey}-baseline-musl`;
  const entry = OPENCODE_RUNTIME_ASSETS[key];
  if (!entry) return null;
  return {
    key,
    ...entry,
    url: `${OPENCODE_RELEASE_BASE}/${entry.asset}`,
  };
}

function runtimeBinaryName(platform) {
  return platform === "win32" ? "opencode.exe" : "opencode";
}

module.exports = {
  OPENCODE_RUNTIME_VERSION,
  OPENCODE_RELEASE_TAG,
  OPENCODE_RELEASE_BASE,
  OPENCODE_RUNTIME_ASSETS,
  isMuslLinux,
  resolveRuntimeAsset,
  runtimeBinaryName,
};
