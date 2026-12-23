/**
 * Private OpenCode runtime provisioning for KernelRouter Desktop.
 *
 * The runtime is always installed under `<dataDir>/opencode/runtime/<version>`
 * with its own binary + license marker, completely separate from a system
 * OpenCode installation. It is preferred from the bundled desktop resources, and
 * downloaded from the pinned official release when absent (verified SHA-256).
 *
 * Android/Termux is intentionally unsupported: no OpenCode download or run.
 */
const crypto = require("node:crypto");
const fs = require("node:fs");
const https = require("node:https");
const os = require("node:os");
const path = require("node:path");
const { extractArchive } = require("./opencodeArchive");
const {
  OPENCODE_RUNTIME_VERSION,
  OPENCODE_RUNTIME_ASSETS,
  resolveRuntimeAsset,
  runtimeBinaryName,
} = require("./opencodeRuntimeManifest");

function privateRuntimeRoot(dataDir, version = OPENCODE_RUNTIME_VERSION) {
  return path.join(path.resolve(dataDir), "opencode", "runtime", version);
}

function privateRuntimeBinary(dataDir, platform = process.platform, version = OPENCODE_RUNTIME_VERSION) {
  return path.join(privateRuntimeRoot(dataDir, version), "bin", runtimeBinaryName(platform));
}

function sha256File(filePath) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash("sha256");
    const stream = fs.createReadStream(filePath);
    stream.on("error", reject);
    stream.on("data", (chunk) => hash.update(chunk));
    stream.on("end", () => resolve(hash.digest("hex")));
  });
}

function downloadToFile(url, targetPath, redirects = 0) {
  return new Promise((resolve, reject) => {
    let parsed;
    try {
      parsed = new URL(url);
    } catch {
      reject(new Error(`invalid OpenCode runtime URL: ${url}`));
      return;
    }
    if (parsed.protocol !== "https:") {
      reject(new Error(`refusing non-HTTPS OpenCode runtime URL: ${url}`));
      return;
    }
    const request = https.get(parsed, { headers: { "user-agent": "KernelRouter-Desktop" } }, (res) => {
      const status = res.statusCode || 0;
      if (status >= 300 && status < 400 && res.headers.location) {
        res.resume();
        if (redirects >= 5) {
          reject(new Error("too many redirects downloading OpenCode runtime"));
          return;
        }
        const nextUrl = new URL(res.headers.location, parsed).toString();
        downloadToFile(nextUrl, targetPath, redirects + 1).then(resolve, reject);
        return;
      }
      if (status !== 200) {
        res.resume();
        reject(new Error(`OpenCode runtime download failed with HTTP ${status}`));
        return;
      }
      fs.mkdirSync(path.dirname(targetPath), { recursive: true });
      const out = fs.createWriteStream(targetPath, { mode: 0o600 });
      res.pipe(out);
      out.on("finish", () => out.close(() => resolve(targetPath)));
      out.on("error", reject);
      res.on("error", reject);
    });
    request.on("error", reject);
    request.setTimeout(120000, () => request.destroy(new Error("OpenCode runtime download timed out")));
  });
}

function copyDirRecursive(sourceDir, targetDir) {
  fs.mkdirSync(targetDir, { recursive: true });
  for (const entry of fs.readdirSync(sourceDir, { withFileTypes: true })) {
    const source = path.join(sourceDir, entry.name);
    const target = path.join(targetDir, entry.name);
    if (entry.isDirectory()) copyDirRecursive(source, target);
    else if (entry.isFile()) fs.copyFileSync(source, target);
  }
}

function findExtractedBinary(extractDir, executable) {
  const direct = path.join(extractDir, executable);
  if (fs.existsSync(direct) && fs.statSync(direct).isFile()) return direct;
  for (const entry of fs.readdirSync(extractDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const candidate = path.join(extractDir, entry.name, executable);
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return candidate;
  }
  throw new Error(`OpenCode runtime archive did not contain ${executable}`);
}

function stageRuntimeFromDir(sourceDir, targetRoot, platform, marker) {
  const tmpRoot = `${targetRoot}.tmp-${process.pid}-${Date.now()}`;
  fs.rmSync(tmpRoot, { recursive: true, force: true });
  fs.mkdirSync(path.join(tmpRoot, "bin"), { recursive: true });
  const executable = runtimeBinaryName(platform);
  const sourceBin = path.join(sourceDir, "bin", executable);
  const fallbackBin = path.join(sourceDir, executable);
  const from = fs.existsSync(sourceBin) ? sourceBin : fallbackBin;
  if (!fs.existsSync(from)) throw new Error(`OpenCode runtime binary missing: ${from}`);
  const destBin = path.join(tmpRoot, "bin", executable);
  fs.copyFileSync(from, destBin);
  if (platform !== "win32") fs.chmodSync(destBin, 0o755);
  for (const name of ["LICENSE", "LICENSE.md", "README.md"]) {
    const candidate = path.join(sourceDir, name);
    if (fs.existsSync(candidate)) fs.copyFileSync(candidate, path.join(tmpRoot, name));
  }
  fs.writeFileSync(
    path.join(tmpRoot, "opencode-runtime.json"),
    JSON.stringify(
      { version: OPENCODE_RUNTIME_VERSION, platform, arch: process.arch, ...marker },
      null,
      2
    ) + "\n"
  );
  fs.rmSync(targetRoot, { recursive: true, force: true });
  fs.mkdirSync(path.dirname(targetRoot), { recursive: true });
  fs.renameSync(tmpRoot, targetRoot);
  return path.join(targetRoot, "bin", executable);
}

/**
 * Ensure the private runtime exists. Returns a structured result so Electron main
 * can log/handle failure without blocking app startup on a missing network.
 */
async function ensureOpencodeRuntime(options = {}) {
  const {
    dataDir,
    platform = process.platform,
    arch = process.arch,
    env = process.env,
    resourcesPath = process.resourcesPath,
    download = true,
    log = () => {},
  } = options;
  if (!dataDir) throw new Error("dataDir is required");
  if (platform === "android" || platform === "freebsd") {
    return { supported: false, installed: false, reason: `unsupported platform: ${platform}` };
  }
  const targetRoot = privateRuntimeRoot(dataDir);
  const targetBinary = privateRuntimeBinary(dataDir, platform);
  if (fs.existsSync(targetBinary)) {
    return { supported: true, installed: true, source: "existing", binaryPath: targetBinary };
  }

  if (resourcesPath) {
    const bundledDir = path.join(resourcesPath, "opencode-runtime", OPENCODE_RUNTIME_VERSION);
    const bundledBin = path.join(bundledDir, "bin", runtimeBinaryName(platform));
    if (fs.existsSync(bundledBin)) {
      let marker = null;
      try {
        marker = JSON.parse(fs.readFileSync(path.join(bundledDir, "opencode-runtime.json"), "utf8"));
      } catch {
        marker = null;
      }
      const markerMismatch =
        marker &&
        ((marker.platform && marker.platform !== platform) ||
          (marker.arch && marker.arch !== arch));
      if (!markerMismatch) {
        log(`[opencode] installing bundled private runtime ${OPENCODE_RUNTIME_VERSION}`);
        const binaryPath = stageRuntimeFromDir(bundledDir, targetRoot, platform, {
          source: "bundled",
          platform,
          arch,
        });
        return { supported: true, installed: true, source: "bundled", binaryPath };
      }
    }
  }

  const asset = resolveRuntimeAsset(platform, arch, env);
  if (!asset) {
    return {
      supported: false,
      installed: false,
      reason: `no pinned OpenCode runtime asset for ${platform}-${arch}`,
    };
  }
  if (!download) {
    return { supported: true, installed: false, reason: "download disabled", asset: asset.asset };
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "kernelrouter-opencode-"));
  try {
    const archivePath = path.join(tmpDir, asset.asset);
    log(`[opencode] downloading official ${asset.asset} (v${OPENCODE_RUNTIME_VERSION})`);
    await downloadToFile(asset.url, archivePath);
    const digest = await sha256File(archivePath);
    if (digest !== asset.sha256) {
      throw new Error(
        `OpenCode runtime SHA-256 mismatch for ${asset.asset}: expected ${asset.sha256}, got ${digest}`
      );
    }
    const extractDir = path.join(tmpDir, "extract");
    extractArchive(fs.readFileSync(archivePath), asset.archive, extractDir);
    const executable = findExtractedBinary(extractDir, asset.executable);
    const sourceDir = path.dirname(executable);
    const binaryPath = stageRuntimeFromDir(sourceDir, targetRoot, platform, {
      source: "download",
      asset: asset.asset,
      sha256: asset.sha256,
      platform,
      arch,
    });
    return {
      supported: true,
      installed: true,
      source: "download",
      binaryPath,
      asset: asset.asset,
      sha256: asset.sha256,
    };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

/**
 * Build-time helper: download + verify + stage one platform/arch runtime into the
 * Electron extraResources staging directory (`<outputRoot>/<version>`).
 */
async function prepareBundledRuntime(options = {}) {
  const {
    outputRoot,
    platform = process.platform,
    arch = process.arch,
    env = process.env,
    download = true,
    log = () => {},
  } = options;
  if (!outputRoot) throw new Error("outputRoot is required");
  if (platform === "android" || platform === "freebsd") {
    throw new Error(`OpenCode runtime is not packaged for ${platform}`);
  }
  const asset = resolveRuntimeAsset(platform, arch, env);
  if (!asset) throw new Error(`no pinned OpenCode runtime asset for ${platform}-${arch}`);
  const targetRoot = path.join(path.resolve(outputRoot), OPENCODE_RUNTIME_VERSION);
  const targetBinary = path.join(targetRoot, "bin", runtimeBinaryName(platform));
  if (fs.existsSync(targetBinary)) {
    let marker = null;
    try {
      marker = JSON.parse(fs.readFileSync(path.join(targetRoot, "opencode-runtime.json"), "utf8"));
    } catch {
      marker = null;
    }
    const matches =
      marker &&
      marker.version === OPENCODE_RUNTIME_VERSION &&
      marker.platform === platform &&
      marker.arch === arch &&
      marker.sha256 === asset.sha256;
    if (matches) {
      return { installed: true, skipped: true, binaryPath: targetBinary };
    }
  }
  if (!download) throw new Error("download disabled");
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "kernelrouter-opencode-build-"));
  try {
    const archivePath = path.join(tmpDir, asset.asset);
    log(`[opencode] downloading official ${asset.asset} (v${OPENCODE_RUNTIME_VERSION})`);
    await downloadToFile(asset.url, archivePath);
    const digest = await sha256File(archivePath);
    if (digest !== asset.sha256) {
      throw new Error(
        `OpenCode runtime SHA-256 mismatch for ${asset.asset}: expected ${asset.sha256}, got ${digest}`
      );
    }
    const extractDir = path.join(tmpDir, "extract");
    extractArchive(fs.readFileSync(archivePath), asset.archive, extractDir);
    const executable = findExtractedBinary(extractDir, asset.executable);
    const binaryPath = stageRuntimeFromDir(path.dirname(executable), targetRoot, platform, {
      source: "download",
      asset: asset.asset,
      sha256: asset.sha256,
      platform,
      arch,
    });
    return { installed: true, skipped: false, binaryPath, asset: asset.asset, sha256: asset.sha256 };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

module.exports = {
  OPENCODE_RUNTIME_VERSION,
  OPENCODE_RUNTIME_ASSETS,
  privateRuntimeRoot,
  privateRuntimeBinary,
  sha256File,
  findExtractedBinary,
  ensureOpencodeRuntime,
  prepareBundledRuntime,
  resolveRuntimeAsset,
};
