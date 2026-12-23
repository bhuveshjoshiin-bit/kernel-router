/**
 * Minimal, dependency-free and path-safe extraction for the pinned OpenCode
 * release archives (tar.gz for POSIX, zip for Windows/macOS). The archive digest
 * is verified before this module is ever called.
 */
const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");

const MAX_ARCHIVE_BYTES = 700 * 1024 * 1024;
const MAX_SINGLE_FILE_BYTES = 512 * 1024 * 1024;

function safeEntryPath(destDir, rawName) {
  const name = String(rawName || "").replace(/\\/g, "/");
  if (!name || name.startsWith("/") || /^[A-Za-z]:/.test(name)) {
    throw new Error(`unsafe archive entry path: ${name}`);
  }
  const parts = name.split("/").filter(Boolean);
  if (parts.length === 0 || parts.some((p) => p === ".." || p === ".")) {
    throw new Error(`unsafe archive entry path: ${name}`);
  }
  const resolvedDest = path.resolve(destDir);
  const target = path.resolve(resolvedDest, ...parts);
  if (target !== resolvedDest && !target.startsWith(resolvedDest + path.sep)) {
    throw new Error(`archive entry escapes destination: ${name}`);
  }
  return { target, relative: parts.join("/") };
}

function extractTarGz(buffer, destDir) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0 || buffer.length > MAX_ARCHIVE_BYTES) {
    throw new Error("invalid tar.gz archive size");
  }
  const tar = zlib.gunzipSync(buffer, { maxOutputLength: MAX_ARCHIVE_BYTES });
  let offset = 0;
  let longName = null;
  let totalBytes = 0;
  while (offset + 512 <= tar.length) {
    const header = tar.subarray(offset, offset + 512);
    if (header.every((byte) => byte === 0)) break;
    const nameField = header.subarray(0, 100);
    const prefixField = header.subarray(345, 500);
    const name = (longName || [prefixField, nameField]
      .map((field) => field.toString("utf8").replace(/\0.*$/, ""))
      .filter(Boolean)
      .join("/"));
    longName = null;
    const sizeText = header
      .subarray(124, 136)
      .toString("ascii")
      .replace(/\0.*$/, "")
      .trim();
    const size = parseInt(sizeText || "0", 8);
    if (!Number.isFinite(size) || size < 0 || size > MAX_SINGLE_FILE_BYTES) {
      throw new Error(`invalid tar entry size for ${name}`);
    }
    const typeflag = String.fromCharCode(header[156] || 48);
    const dataStart = offset + 512;
    const dataEnd = dataStart + size;
    if (dataEnd > tar.length) throw new Error(`truncated tar entry: ${name}`);
    const data = tar.subarray(dataStart, dataEnd);

    if (typeflag === "L") {
      longName = data.toString("utf8").replace(/\0.*$/, "");
      offset = dataStart + Math.ceil(size / 512) * 512;
      continue;
    }
    if (typeflag === "x" || typeflag === "g" || typeflag === "K") {
      // PAX metadata headers precede the following entry; names fit in the
      // ustar fields for the official release archives.
      offset = dataStart + Math.ceil(size / 512) * 512;
      continue;
    }
    if (typeflag !== "0" && typeflag !== "\0") {
      // Directories/symlinks/devices are not needed and never extracted.
      offset = dataStart + Math.ceil(size / 512) * 512;
      continue;
    }
    const { target } = safeEntryPath(destDir, name);
    totalBytes += size;
    if (totalBytes > MAX_ARCHIVE_BYTES) throw new Error("tar.gz archive exceeds size limit");
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, Buffer.from(data));
    offset = dataStart + Math.ceil(size / 512) * 512;
  }
}

let crcTable = null;
function crc32(buffer) {
  if (!crcTable) {
    crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      crcTable[n] = c >>> 0;
    }
  }
  let crc = 0xffffffff;
  for (let i = 0; i < buffer.length; i++) {
    crc = crcTable[(crc ^ buffer[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function findEocd(buffer) {
  const min = Math.max(0, buffer.length - 65557);
  for (let i = buffer.length - 22; i >= min; i--) {
    if (buffer.readUInt32LE(i) === 0x06054b50) return i;
  }
  return -1;
}

function extractZip(buffer, destDir) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0 || buffer.length > MAX_ARCHIVE_BYTES) {
    throw new Error("invalid zip archive size");
  }
  const eocd = findEocd(buffer);
  if (eocd < 0) throw new Error("invalid zip archive: missing central directory");
  const entryCount = buffer.readUInt16LE(eocd + 10);
  const centralSize = buffer.readUInt32LE(eocd + 12);
  const centralOffset = buffer.readUInt32LE(eocd + 16);
  if (centralOffset + centralSize > buffer.length) {
    throw new Error("invalid zip archive: central directory out of range");
  }
  let cursor = centralOffset;
  let totalBytes = 0;
  for (let i = 0; i < entryCount; i++) {
    if (cursor + 46 > buffer.length || buffer.readUInt32LE(cursor) !== 0x02014b50) {
      throw new Error("invalid zip archive: bad central directory entry");
    }
    const method = buffer.readUInt16LE(cursor + 10);
    const expectedCrc = buffer.readUInt32LE(cursor + 16);
    const compressedSize = buffer.readUInt32LE(cursor + 20);
    const uncompressedSize = buffer.readUInt32LE(cursor + 24);
    const nameLen = buffer.readUInt16LE(cursor + 28);
    const extraLen = buffer.readUInt16LE(cursor + 30);
    const commentLen = buffer.readUInt16LE(cursor + 32);
    const localOffset = buffer.readUInt32LE(cursor + 42);
    const rawName = buffer
      .subarray(cursor + 46, cursor + 46 + nameLen)
      .toString("utf8");
    cursor += 46 + nameLen + extraLen + commentLen;

    if (!rawName || rawName.endsWith("/")) continue;
    if (uncompressedSize > MAX_SINGLE_FILE_BYTES || compressedSize > MAX_SINGLE_FILE_BYTES) {
      throw new Error(`zip entry exceeds size limit: ${rawName}`);
    }
    if (localOffset + 30 > buffer.length || buffer.readUInt32LE(localOffset) !== 0x04034b50) {
      throw new Error(`invalid zip local header: ${rawName}`);
    }
    const localNameLen = buffer.readUInt16LE(localOffset + 26);
    const localExtraLen = buffer.readUInt16LE(localOffset + 28);
    const dataStart = localOffset + 30 + localNameLen + localExtraLen;
    const compressed = buffer.subarray(dataStart, dataStart + compressedSize);
    if (compressed.length !== compressedSize) {
      throw new Error(`truncated zip entry: ${rawName}`);
    }
    let data;
    if (method === 0) data = Buffer.from(compressed);
    else if (method === 8) {
      data = zlib.inflateRawSync(compressed, { maxOutputLength: MAX_SINGLE_FILE_BYTES });
    } else {
      throw new Error(`unsupported zip compression method ${method}: ${rawName}`);
    }
    if (data.length !== uncompressedSize) {
      throw new Error(`zip entry size mismatch: ${rawName}`);
    }
    if (crc32(data) !== expectedCrc) {
      throw new Error(`zip entry CRC mismatch: ${rawName}`);
    }
    totalBytes += data.length;
    if (totalBytes > MAX_ARCHIVE_BYTES) throw new Error("zip archive exceeds size limit");
    const { target } = safeEntryPath(destDir, rawName);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, data);
  }
}

function extractArchive(buffer, archiveType, destDir) {
  fs.mkdirSync(destDir, { recursive: true });
  if (archiveType === "tar.gz") extractTarGz(buffer, destDir);
  else if (archiveType === "zip") extractZip(buffer, destDir);
  else throw new Error(`unsupported archive type: ${archiveType}`);
}

module.exports = { safeEntryPath, extractTarGz, extractZip, extractArchive, crc32 };
