#!/usr/bin/env node
/**
 * Generate every KernelRouter app/PWA/Electron/Android icon from the operator-supplied
 * logo (`packaging/assets/kernelrouter-logo.png`, 256×256 PNG).
 *
 * Pure JS (pngjs), no native `sharp`, so it runs on Android/Termux as well as CI.
 * The source artwork is never cropped; sizes only scale it.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  buildIcns,
  buildIco,
  containPng,
  encodePng,
  readPng,
  resizePng,
  roundCornersPng,
} from "./pngImage.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
export const DEFAULT_LOGO_SOURCE = path.join(ROOT, "packaging/assets/kernelrouter-logo.png");

function write(target, buffer, label) {
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, buffer);
  console.log(`wrote ${path.relative(ROOT, target)} ${label}`);
}

function svgFromPng(pngBuffer, size) {
  const base64 = pngBuffer.toString("base64");
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">`,
    `  <image width="${size}" height="${size}" href="data:image/png;base64,${base64}" preserveAspectRatio="xMidYMid meet"/>`,
    `</svg>`,
    "",
  ].join("\n");
}

export function generateKernelRouterIcons({ source = DEFAULT_LOGO_SOURCE, root = ROOT } = {}) {
  const sourceBytes = fs.readFileSync(source);
  const logo = readPng(sourceBytes);
  const logoRound = roundCornersPng(logo, 0.22);

  const png = (image, size) => encodePng(resizePng(image, size));

  // In-app / PWA raster assets.
  write(path.join(root, "public/brand/kernelrouter-logo.png"), sourceBytes, "(source copy)");
  write(path.join(root, "public/icon-512.png"), png(logoRound, 512), "(512x512)");
  write(path.join(root, "public/icon-192.png"), png(logoRound, 192), "(192x192)");
  write(path.join(root, "public/apple-touch-icon.png"), png(logoRound, 180), "(180x180)");
  write(
    path.join(root, "public/favicon.ico"),
    buildIco([16, 32, 48, 64, 96, 128, 256].map((size) => ({ size, png: png(logoRound, size) }))),
    "(16/32/48/64/96/128/256)"
  );

  // SVG wrappers embed the supplied raster so old skull artwork disappears everywhere.
  write(
    path.join(root, "public/favicon.svg"),
    Buffer.from(svgFromPng(png(logoRound, 128), 64)),
    "(embedded logo)"
  );
  write(
    path.join(root, "public/kernelrouter-icon.svg"),
    Buffer.from(svgFromPng(png(logoRound, 512), 512)),
    "(embedded logo)"
  );
  write(
    path.join(root, "public/apple-touch-icon.svg"),
    Buffer.from(svgFromPng(png(logoRound, 180), 180)),
    "(embedded logo)"
  );
  write(
    path.join(root, "public/icon-192.svg"),
    Buffer.from(svgFromPng(png(logoRound, 192), 192)),
    "(embedded logo)"
  );

  // Electron desktop/tray icons.
  write(path.join(root, "electron/assets/icon.png"), png(logoRound, 512), "(512x512)");
  write(
    path.join(root, "electron/assets/icon.ico"),
    buildIco([16, 32, 48, 64, 128, 256].map((size) => ({ size, png: png(logoRound, size) }))),
    "(16/32/48/64/128/256)"
  );
  write(path.join(root, "electron/assets/tray-icon.png"), png(logoRound, 32), "(32x32)");
  write(
    path.join(root, "electron/assets/icon.icns"),
    buildIcns([
      ["ic07", png(logoRound, 128)],
      ["ic08", png(logoRound, 256)],
      ["ic09", png(logoRound, 512)],
    ]),
    "(128/256/512)"
  );

  // Windows Store AppX tiles (contain on transparent canvas).
  const appxDir = path.join(root, "electron/assets/appx");
  const appxTiles = [
    ["StoreLogo.png", 50, 50],
    ["Square150x150Logo.png", 150, 150],
    ["Square44x44Logo.png", 44, 44],
    ["Wide310x150Logo.png", 310, 150],
  ];
  for (const [name, width, height] of appxTiles) {
    const tile = containPng(logoRound, width, height, null);
    write(path.join(appxDir, name), encodePng(tile), `(${width}x${height})`);
  }

  // Android legacy launcher icons + adaptive foreground (kept inside the 66dp safe zone).
  const resDir = path.join(root, "packaging/android/app/src/main/res");
  const densities = [
    ["mdpi", 48],
    ["hdpi", 72],
    ["xhdpi", 96],
    ["xxhdpi", 144],
    ["xxxhdpi", 192],
  ];
  for (const [density, size] of densities) {
    const leg = png(logoRound, size);
    write(path.join(resDir, `mipmap-${density}/ic_launcher.png`), leg, `(${size}x${size})`);
    write(path.join(resDir, `mipmap-${density}/ic_launcher_round.png`), leg, `(${size}x${size})`);
  }
  // 108dp @ xxxhdpi = 432px; logo occupies 72dp (288px) centered on the near-black plate.
  const adaptiveForeground = containPng(logo, 432, 432, [0, 0, 4, 255]);
  const insetLogo = containPng(logo, 288, 288, [0, 0, 4, 255]);
  for (let y = 0; y < 432; y++) {
    for (let x = 0; x < 432; x++) {
      const dst = (y * 432 + x) * 4;
      const inInset = x >= 72 && x < 360 && y >= 72 && y < 360;
      if (inInset) {
        const src = ((y - 72) * 288 + (x - 72)) * 4;
        adaptiveForeground.data[dst] = insetLogo.data[src];
        adaptiveForeground.data[dst + 1] = insetLogo.data[src + 1];
        adaptiveForeground.data[dst + 2] = insetLogo.data[src + 2];
      } else {
        adaptiveForeground.data[dst] = 0;
        adaptiveForeground.data[dst + 1] = 0;
        adaptiveForeground.data[dst + 2] = 4;
      }
      adaptiveForeground.data[dst + 3] = 255;
    }
  }
  write(
    path.join(resDir, "drawable-nodpi/ic_launcher_foreground.png"),
    encodePng(adaptiveForeground),
    "(432x432 adaptive foreground)"
  );
  // Old vector foreground is removed so only the supplied logo provides launcher artwork.
  const oldForeground = path.join(resDir, "drawable/ic_launcher_foreground.xml");
  if (fs.existsSync(oldForeground)) fs.rmSync(oldForeground);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const sourceArgIndex = process.argv.indexOf("--source");
  const source =
    sourceArgIndex !== -1 && process.argv[sourceArgIndex + 1]
      ? path.resolve(process.argv[sourceArgIndex + 1])
      : DEFAULT_LOGO_SOURCE;
  generateKernelRouterIcons({ source });
}
