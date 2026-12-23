import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { createRequire } from "node:module";
import zlib from "node:zlib";

const require = createRequire(import.meta.url);
const runtime = require("../../electron/lib/opencodeRuntime.js");
const archive = require("../../electron/lib/opencodeArchive.js");
const manifest = require("../../electron/lib/opencodeRuntimeManifest.js");
const { buildServerEnv, opencodePrivateHome } =
  await import("../../open-sse/services/opencodeServerSafety.ts");
const { OPENCODE_PRIVATE_RUNTIME_VERSION, opencodePrivateRuntimeCandidates } =
  await import("../../open-sse/services/opencodeServerWire.ts");

function tmpDir(prefix: string): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

test("manifest pins OpenCode v1.19.6 with official HTTPS assets and SHA-256 digests", () => {
  assert.equal(manifest.OPENCODE_RUNTIME_VERSION, "1.19.6");
  assert.equal(OPENCODE_PRIVATE_RUNTIME_VERSION, manifest.OPENCODE_RUNTIME_VERSION);
  const keys = Object.keys(manifest.OPENCODE_RUNTIME_ASSETS);
  assert.ok(keys.includes("linux-x64"));
  assert.ok(keys.includes("linux-arm64"));
  assert.ok(keys.includes("win32-x64"));
  assert.ok(keys.includes("darwin-arm64"));
  for (const [key, asset] of Object.entries(manifest.OPENCODE_RUNTIME_ASSETS) as Array<
    [string, { asset: string; archive: string; sha256: string; executable: string }]
  >) {
    assert.match(asset.asset, new RegExp(`^opencode-.*\\.(?:tar\\.gz|zip)$`), key);
    assert.match(asset.sha256, /^[0-9a-f]{64}$/, key);
    assert.ok(asset.archive === "tar.gz" || asset.archive === "zip", key);
  }
  assert.equal(manifest.OPENCODE_RELEASE_TAG, "v1.19.6");
  assert.match(
    manifest.OPENCODE_RELEASE_BASE,
    /^https:\/\/github\.com\/anomalyco\/opencode\/releases\/download\/v1\.19\.6$/
  );
});

test("resolveRuntimeAsset selects host assets and never selects Android/Termux", () => {
  assert.equal(runtime.resolveRuntimeAsset("android", "arm64", {}), null);
  const linux = runtime.resolveRuntimeAsset("linux", "x64", { KERNELROUTER_OPENCODE_LIBC: "glibc" });
  assert.equal(linux.asset, "opencode-linux-x64.tar.gz");
  assert.equal(
    linux.sha256,
    "47734e08968b30cc22a0bffb6d9feeed76ad4aa743213a12122040392d09a057"
  );
  assert.match(linux.url, /^https:\/\/github\.com\/anomalyco\/opencode\/releases\/download\//);
  const linuxMusl = runtime.resolveRuntimeAsset("linux", "arm64", {
    KERNELROUTER_OPENCODE_LIBC: "musl",
  });
  assert.equal(linuxMusl.asset, "opencode-linux-arm64-musl.tar.gz");
  const win = runtime.resolveRuntimeAsset("win32", "x64", {});
  assert.equal(win.asset, "opencode-windows-x64.zip");
  assert.equal(win.executable, "opencode.exe");
  const mac = runtime.resolveRuntimeAsset("darwin", "arm64", {});
  assert.equal(mac.asset, "opencode-darwin-arm64.zip");
});

function makeTarGz(entries: Record<string, Buffer>): Buffer {
  const blocks: Buffer[] = [];
  for (const [name, data] of Object.entries(entries)) {
    const header = Buffer.alloc(512, 0);
    header.write(name, 0, 100, "utf8");
    header.write("0000644\0", 100, 8, "ascii");
    header.write("0000000\0", 108, 8, "ascii");
    header.write("0000000\0", 116, 8, "ascii");
    header.write(`${data.length.toString(8).padStart(11, "0")}\0`, 124, 12, "ascii");
    header.write("00000000000\0", 136, 12, "ascii");
    header.write("        ", 148, 8, "ascii");
    header.write("0", 156, 1, "ascii");
    header.write("ustar\0", 257, 6, "ascii");
    blocks.push(header, data, Buffer.alloc((512 - (data.length % 512)) % 512, 0));
  }
  blocks.push(Buffer.alloc(1024, 0));
  return zlib.gzipSync(Buffer.concat(blocks));
}

function makeStoredZip(entries: Record<string, Buffer>): Buffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;
  for (const [name, data] of Object.entries(entries)) {
    const nameBuf = Buffer.from(name, "utf8");
    const crc = archive.crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0, 6);
    local.writeUInt16LE(0, 8);
    local.writeUInt16LE(0, 10);
    local.writeUInt16LE(0, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);
    localParts.push(local, nameBuf, data);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0, 8);
    central.writeUInt16LE(0, 10);
    central.writeUInt16LE(0, 12);
    central.writeUInt16LE(0, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE(0, 38);
    central.writeUInt32LE(offset, 42);
    centralParts.push(central, nameBuf);
    offset += local.length + nameBuf.length + data.length;
  }
  const central = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(Object.keys(entries).length, 8);
  eocd.writeUInt16LE(Object.keys(entries).length, 10);
  eocd.writeUInt32LE(central.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);
  return Buffer.concat([...localParts, central, eocd]);
}

test("archive extraction handles tar.gz and zip, and rejects traversal", (t) => {
  const root = tmpDir("kr-oc-extract-");
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const payload = Buffer.from("#!/bin/sh\necho opencode-v1\n");
  const tarDir = path.join(root, "tar");
  archive.extractArchive(
    makeTarGz({ opencode: payload, LICENSE: Buffer.from("MIT\n") }),
    "tar.gz",
    tarDir
  );
  assert.deepEqual(fs.readFileSync(path.join(tarDir, "opencode")), payload);

  const zipDir = path.join(root, "zip");
  archive.extractArchive(
    makeStoredZip({ "opencode.exe": payload, License: Buffer.from("MIT\n") }),
    "zip",
    zipDir
  );
  assert.deepEqual(fs.readFileSync(path.join(zipDir, "opencode.exe")), payload);

  assert.throws(() => archive.safeEntryPath(root, "../escape"), /unsafe archive entry/);
  assert.throws(() => archive.safeEntryPath(root, "/etc/passwd"), /unsafe archive entry/);
  assert.throws(
    () =>
      archive.extractArchive(
        makeTarGz({ "../escape": payload }),
        "tar.gz",
        path.join(root, "evil")
      ),
    /unsafe archive entry/
  );
});

test("ensureOpencodeRuntime copies a bundled private runtime into the data dir (separate from system)", async (t) => {
  const root = tmpDir("kr-oc-bundle-");
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const resourcesPath = path.join(root, "resources");
  const bundled = path.join(resourcesPath, "opencode-runtime", "1.19.6");
  fs.mkdirSync(path.join(bundled, "bin"), { recursive: true });
  fs.writeFileSync(path.join(bundled, "bin", "opencode"), "#!/bin/sh\n", { mode: 0o755 });
  fs.writeFileSync(path.join(bundled, "LICENSE"), "MIT\n");
  fs.writeFileSync(
    path.join(bundled, "opencode-runtime.json"),
    JSON.stringify({ version: "1.19.6", platform: "linux", arch: "x64" })
  );
  const dataDir = path.join(root, "data");
  const result = await runtime.ensureOpencodeRuntime({
    dataDir,
    platform: "linux",
    arch: "x64",
    resourcesPath,
    download: false,
  });
  assert.equal(result.installed, true);
  assert.equal(result.source, "bundled");
  assert.equal(result.binaryPath, path.join(dataDir, "opencode", "runtime", "1.19.6", "bin", "opencode"));
  assert.ok(fs.existsSync(result.binaryPath));
  assert.equal(fs.statSync(result.binaryPath).mode & 0o777, 0o755);
  assert.ok(fs.existsSync(path.join(dataDir, "opencode", "runtime", "1.19.6", "LICENSE")));

  const again = await runtime.ensureOpencodeRuntime({
    dataDir,
    platform: "linux",
    arch: "x64",
    resourcesPath,
    download: false,
  });
  assert.equal(again.source, "existing");
});

test("ensureOpencodeRuntime does nothing on Android/Termux", async () => {
  const result = await runtime.ensureOpencodeRuntime({
    dataDir: "/tmp/unused-kr",
    platform: "android",
    arch: "arm64",
    download: true,
  });
  assert.equal(result.supported, false);
  assert.equal(result.installed, false);
  assert.match(result.reason, /unsupported platform: android/);
});

test("prepareBundledRuntime skips an already staged matching runtime without network", async (t) => {
  const outputRoot = tmpDir("kr-oc-stage-");
  t.after(() => fs.rmSync(outputRoot, { recursive: true, force: true }));
  const targetRoot = path.join(outputRoot, "1.19.6");
  fs.mkdirSync(path.join(targetRoot, "bin"), { recursive: true });
  fs.writeFileSync(path.join(targetRoot, "bin", "opencode"), "#!/bin/sh\n", { mode: 0o755 });
  fs.writeFileSync(
    path.join(targetRoot, "opencode-runtime.json"),
    JSON.stringify({
      version: "1.19.6",
      platform: "linux",
      arch: "x64",
      sha256: manifest.OPENCODE_RUNTIME_ASSETS["linux-x64"].sha256,
    })
  );
  const result = await runtime.prepareBundledRuntime({
    outputRoot,
    platform: "linux",
    arch: "x64",
    env: { KERNELROUTER_OPENCODE_LIBC: "glibc" },
    download: false,
  });
  assert.equal(result.installed, true);
  assert.equal(result.skipped, true);
  assert.equal(result.binaryPath, path.join(targetRoot, "bin", "opencode"));
});

test("private XDG home and lookup paths live under KernelRouter DATA_DIR", () => {
  const home = opencodePrivateHome("/srv/kr");
  assert.equal(home.config, "/srv/kr/opencode/home/config");
  const candidates = opencodePrivateRuntimeCandidates("linux", { DATA_DIR: "/srv/kr" });
  assert.equal(candidates[0], "/srv/kr/opencode/runtime/1.19.6/bin/opencode");
  const env = buildServerEnv({ HOME: "/home/op" }, { dataDir: "/srv/kr" });
  assert.equal(env.XDG_CONFIG_HOME, home.config);
  assert.equal(env.XDG_DATA_HOME, home.data);
});
