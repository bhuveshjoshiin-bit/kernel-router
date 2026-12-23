/**
 * Pure-JS PNG helpers for KernelRouter's build-time icon scripts.
 * Uses pngjs (already present in the dependency tree) so icon generation works on
 * Android/Termux and CI hosts without the native `sharp` binary.
 */
import { PNG } from "pngjs";

export function readPng(buffer) {
  return PNG.sync.read(buffer);
}

export function encodePng(png) {
  return PNG.sync.write(png, { colorType: 6 });
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

/** High-quality-enough resampling for icon sizes (area average on downscale, bilinear on upscale). */
export function resizePng(source, width, height = width) {
  const dst = new PNG({ width, height });
  const sx = source.width / width;
  const sy = source.height / height;
  const downscale = sx >= 1 && sy >= 1;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (downscale) {
        const x0 = Math.floor(x * sx);
        const x1 = Math.min(source.width, Math.max(x0 + 1, Math.ceil((x + 1) * sx)));
        const y0 = Math.floor(y * sy);
        const y1 = Math.min(source.height, Math.max(y0 + 1, Math.ceil((y + 1) * sy)));
        let r = 0;
        let g = 0;
        let b = 0;
        let a = 0;
        let count = 0;
        for (let py = y0; py < y1; py++) {
          for (let px = x0; px < x1; px++) {
            const idx = (py * source.width + px) * 4;
            const alpha = source.data[idx + 3] / 255;
            r += source.data[idx] * alpha;
            g += source.data[idx + 1] * alpha;
            b += source.data[idx + 2] * alpha;
            a += alpha;
            count++;
          }
        }
        const out = (y * width + x) * 4;
        if (a > 0) {
          dst.data[out] = Math.round(clamp(r / a, 0, 255));
          dst.data[out + 1] = Math.round(clamp(g / a, 0, 255));
          dst.data[out + 2] = Math.round(clamp(b / a, 0, 255));
          dst.data[out + 3] = Math.round(clamp((a / count) * 255, 0, 255));
        }
      } else {
        const fx = (x + 0.5) * sx - 0.5;
        const fy = (y + 0.5) * sy - 0.5;
        const x0 = clamp(Math.floor(fx), 0, source.width - 1);
        const y0 = clamp(Math.floor(fy), 0, source.height - 1);
        const x1 = clamp(x0 + 1, 0, source.width - 1);
        const y1 = clamp(y0 + 1, 0, source.height - 1);
        const tx = clamp(fx - x0, 0, 1);
        const ty = clamp(fy - y0, 0, 1);
        const sample = (px, py, channel) => source.data[(py * source.width + px) * 4 + channel];
        const out = (y * width + x) * 4;
        for (let c = 0; c < 4; c++) {
          const top = sample(x0, y0, c) * (1 - tx) + sample(x1, y0, c) * tx;
          const bottom = sample(x0, y1, c) * (1 - tx) + sample(x1, y1, c) * tx;
          dst.data[out + c] = Math.round(clamp(top * (1 - ty) + bottom * ty, 0, 255));
        }
      }
    }
  }
  return dst;
}

/** Draw the source image contained (uncropped) on a canvas, optionally on an opaque background. */
export function containPng(source, width, height, background = null) {
  const dst = new PNG({ width, height });
  if (background) {
    for (let i = 0; i < dst.data.length; i += 4) {
      dst.data[i] = background[0];
      dst.data[i + 1] = background[1];
      dst.data[i + 2] = background[2];
      dst.data[i + 3] = background[3] ?? 255;
    }
  }
  const scale = Math.min(width / source.width, height / source.height);
  const targetW = Math.max(1, Math.round(source.width * scale));
  const targetH = Math.max(1, Math.round(source.height * scale));
  const resized = resizePng(source, targetW, targetH);
  const offsetX = Math.floor((width - targetW) / 2);
  const offsetY = Math.floor((height - targetH) / 2);
  for (let y = 0; y < targetH; y++) {
    for (let x = 0; x < targetW; x++) {
      const srcIdx = (y * targetW + x) * 4;
      const dstIdx = ((offsetY + y) * width + (offsetX + x)) * 4;
      const alpha = resized.data[srcIdx + 3] / 255;
      if (alpha <= 0) continue;
      const srcR = resized.data[srcIdx];
      const srcG = resized.data[srcIdx + 1];
      const srcB = resized.data[srcIdx + 2];
      if (background) {
        dst.data[dstIdx] = Math.round(srcR * alpha + dst.data[dstIdx] * (1 - alpha));
        dst.data[dstIdx + 1] = Math.round(srcG * alpha + dst.data[dstIdx + 1] * (1 - alpha));
        dst.data[dstIdx + 2] = Math.round(srcB * alpha + dst.data[dstIdx + 2] * (1 - alpha));
        dst.data[dstIdx + 3] = 255;
      } else {
        dst.data[dstIdx] = srcR;
        dst.data[dstIdx + 1] = srcG;
        dst.data[dstIdx + 2] = srcB;
        dst.data[dstIdx + 3] = Math.round(alpha * 255);
      }
    }
  }
  return dst;
}

/** Apply an anti-aliased rounded-square alpha mask (for legacy launcher/icon tiles). */
export function roundCornersPng(source, radiusRatio = 0.2) {
  const { width, height } = source;
  const radius = Math.min(width, height) * radiusRatio;
  const dst = new PNG({ width, height });
  dst.data.set(source.data);
  const samples = 4;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let covered = 0;
      for (let sy = 0; sy < samples; sy++) {
        for (let sx = 0; sx < samples; sx++) {
          const px = x + (sx + 0.5) / samples;
          const py = y + (sy + 0.5) / samples;
          const cx = clamp(px, radius, width - radius);
          const cy = clamp(py, radius, height - radius);
          if (Math.hypot(px - cx, py - cy) <= radius) covered++;
        }
      }
      const idx = (y * width + x) * 4;
      dst.data[idx + 3] = Math.round((source.data[idx + 3] * covered) / (samples * samples));
    }
  }
  return dst;
}

/** Multi-frame ICO container with PNG-compressed frames (16×16 … 256×256). */
export function buildIco(frames) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(frames.length, 4);
  let offset = 6 + 16 * frames.length;
  const entries = frames.map(({ size, png }) => {
    const entry = Buffer.alloc(16);
    entry.writeUInt8(size >= 256 ? 0 : size, 0);
    entry.writeUInt8(size >= 256 ? 0 : size, 1);
    entry.writeUInt8(0, 2);
    entry.writeUInt8(0, 3);
    entry.writeUInt16LE(1, 4);
    entry.writeUInt16LE(32, 6);
    entry.writeUInt32LE(png.length, 8);
    entry.writeUInt32LE(offset, 12);
    offset += png.length;
    return entry;
  });
  return Buffer.concat([header, ...entries, ...frames.map((frame) => frame.png)]);
}

/** ICNS container with PNG-compressed chunks. */
export function buildIcns(entries) {
  const chunks = entries.map(([type, pngBuffer]) => {
    const header = Buffer.alloc(8);
    header.write(type, 0, 4, "ascii");
    header.writeUInt32BE(pngBuffer.length + 8, 4);
    return Buffer.concat([header, pngBuffer]);
  });
  const total = 8 + chunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const header = Buffer.alloc(8);
  header.write("icns", 0, 4, "ascii");
  header.writeUInt32BE(total, 4);
  return Buffer.concat([header, ...chunks]);
}
