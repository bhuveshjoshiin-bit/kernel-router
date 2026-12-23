import { realpathSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { containPng, encodePng, readPng } from "./pngImage.mjs";

const assets = new URL("../../electron/assets/", import.meta.url);
const defaultSource = fileURLToPath(new URL("icon.png", assets));
const defaultOutputDir = fileURLToPath(new URL("appx/", assets));

export const APPX_TILES = [
  ["StoreLogo.png", 50, 50],
  ["Square150x150Logo.png", 150, 150],
  ["Square44x44Logo.png", 44, 44],
  ["Wide310x150Logo.png", 310, 150],
];

export async function generateAppxTiles({ source, outputDir } = {}) {
  const resolvedSource = source ?? defaultSource;
  const resolvedOutput = outputDir ?? defaultOutputDir;
  await mkdir(resolvedOutput, { recursive: true });
  const logo = readPng(await readFile(resolvedSource));
  await Promise.all(
    APPX_TILES.map(([name, width, height]) =>
      writeFile(join(resolvedOutput, name), encodePng(containPng(logo, width, height, null)))
    )
  );
}

if (process.argv[1] && realpathSync(process.argv[1]) === import.meta.filename) {
  await generateAppxTiles();
}
