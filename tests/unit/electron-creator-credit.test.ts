/**
 * Product credit and upstream attribution in the desktop app metadata.
 *
 * KernelRouter is authored by Y#U and based on OmniRoute. The desktop metadata
 * therefore names Y#U as author while keeping the upstream OmniRoute creator
 * credit in contributors and the native About panel.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const electronDir = join(import.meta.dirname, "../../electron");
const CREATOR_NAME = "Diego Souza";
const CREATOR_URL = "https://github.com/diegosouzapw";

describe("Electron desktop app creator credit", () => {
  const pkg = JSON.parse(readFileSync(join(electronDir, "package.json"), "utf8"));

  it("names Y#U as author and preserves the upstream OmniRoute creator as a contributor", () => {
    assert.equal(pkg.author, "Y#U");
    assert.deepEqual(pkg.contributors, [
      {
        name: CREATOR_NAME,
        email: "support@omniroute.online",
        url: CREATOR_URL,
      },
    ]);
  });

  it("keeps KernelRouter as copyright holder with the upstream OmniRoute attribution", () => {
    assert.equal(
      pkg.build?.copyright,
      "Copyright © 2026 KernelRouter by Y#U. Based on OmniRoute © 2026 Cheaper Inference."
    );
  });

  it("sets the About panel credits to KernelRouter and the upstream creator credit", () => {
    const mainSrc = readFileSync(join(electronDir, "main.js"), "utf8");
    assert.match(mainSrc, /app\.setAboutPanelOptions\(/);
    assert.ok(
      mainSrc.includes("KernelRouter by Y#U. Based on OmniRoute, created by Diego Souza"),
      "main.js must show the KernelRouter credit and upstream attribution"
    );
    assert.ok(
      mainSrc.includes(`Created by ${CREATOR_NAME} (${CREATOR_URL})`) ||
        mainSrc.includes(`created by ${CREATOR_NAME} (${CREATOR_URL})`),
      "main.js must keep the upstream creator profile link"
    );
  });
});
