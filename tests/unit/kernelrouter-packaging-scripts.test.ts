import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const REPO_ROOT = path.join(import.meta.dirname, "..", "..");
const read = (rel: string) => fs.readFileSync(path.join(REPO_ROOT, rel), "utf8");

test("desktop packaging wrappers exist and target their native build hosts", () => {
  const windows = path.join(REPO_ROOT, "scripts/build/build-kernelrouter-windows.ps1");
  const linux = path.join(REPO_ROOT, "scripts/build/build-kernelrouter-linux.sh");
  assert.ok(fs.existsSync(windows), "Windows build script exists");
  assert.ok(fs.existsSync(linux), "Linux build script exists");
  assert.notEqual(fs.statSync(linux).mode & 0o111, 0, "Linux build script is executable");

  const winScript = read("scripts/build/build-kernelrouter-windows.ps1");
  assert.match(winScript, /Windows_NT/);
  assert.match(winScript, /npm ci --ignore-scripts/);
  assert.match(winScript, /npm run build/);
  assert.match(winScript, /electron-builder --win --publish never/);
  assert.match(winScript, /Without producing a Windows \.exe/i);

  const linuxScript = read("scripts/build/build-kernelrouter-linux.sh");
  assert.match(linuxScript, /uname -s/);
  assert.match(linuxScript, /npm ci --ignore-scripts/);
  assert.match(linuxScript, /electron-builder --linux --publish never/);
  assert.match(linuxScript, /AppImage/);
  assert.match(linuxScript, /\.deb/);
  assert.match(linuxScript, /without producing an AppImage or DEB/i);

  assert.doesNotMatch(winScript, /New-Item[^\n]*\.exe/, "must not fabricate .exe files");
  assert.doesNotMatch(linuxScript, /\btouch\b[^\n]*\.(AppImage|deb)/, "must not fabricate Linux artifacts");
});

test("packaging documentation covers dependencies, versioning, release notes and honest status", () => {
  const guide = read("packaging/README.md");
  for (const needle of [
    "build-kernelrouter-windows.ps1",
    "build-kernelrouter-linux.sh",
    "build-kernelrouter-android.sh",
    "JDK 17",
    "Android SDK Platform 34",
    "Version management",
    "Dependency documentation",
    "Release notes",
    "3.8.56",
    "308056",
  ]) {
    assert.ok(guide.includes(needle), `packaging/README.md mentions ${needle}`);
  }

  const notes = read("packaging/RELEASE_NOTES.md");
  assert.match(notes, /KernelRouter 3\.8\.56/);
  assert.match(notes, /actually built and verified/i);
  assert.match(notes, /no Windows build host/i);
  assert.match(notes, /no Linux build host/i);
  assert.match(notes, /by Y#U/);
  assert.match(notes, /MIT/);
  assert.match(notes, /OmniRoute/);

  const androidGradle = read("packaging/android/app/build.gradle");
  assert.match(androidGradle, /versionName "3\.8\.56"/);
  assert.match(androidGradle, /versionCode 308056/);
});

test("dark kit cards share the frosted glass surface and keep inset panels flat", () => {
  const css = read("src/app/globals.css");
  const cardBlock = css.slice(
    css.indexOf('html[data-theme="dark"] :is(.ci-card, .ci-dialog, .ci-popover, .ci-sheet) {'),
    css.indexOf("/* Nested inset panels")
  );
  assert.match(cardBlock, /background-image: linear-gradient/);
  assert.match(cardBlock, /box-shadow:/);
  assert.match(cardBlock, /backdrop-filter: blur/);
  assert.match(
    css,
    /html\[data-theme="dark"\] \.ci-card\[data-surface="inset"\] \{\s*background-image: none;/
  );
});

test("sidebar search and brand mark match the glass shell", () => {
  const css = read("src/app/globals.css");
  assert.match(css, /\.kr-sidebar-search\s*\{[^}]*background-color: transparent;[^}]*backdrop-filter: blur/s);
  assert.match(css, /:is\(\.kr-sidebar-search \.ci-input-shell, \.kr-search-trigger\)\s*\{/);
  assert.match(css, /html\[data-theme="dark"\] :is\(\.kr-sidebar-search \.ci-input-shell, \.kr-search-trigger\)\s*\{[^}]*rgb\(78 112 255 \/ 0\.16\)/s);
  assert.match(css, /\.ci-input-shell \.ci-input\s*\{[^}]*background: transparent/s);
  assert.match(css, /\.kr-mark\s*\{[^}]*border-radius: 28%/s);
  const sidebar = read("src/shared/components/Sidebar.tsx");
  assert.match(sidebar, /className="kr-sidebar-search sticky/);
  assert.match(sidebar, /className="kr-mark size-6 object-contain"/);
  assert.match(read("src/shared/components/OmniRouteLogo.tsx"), /className="kr-mark size-6 object-contain"/);
  assert.match(read("src/shared/components/Header.tsx"), /className="kr-search-trigger hidden md:inline-flex"/);
});

test("light theme is the default with glass, 3D tilt and ambient motion", () => {
  assert.match(read("src/shared/constants/appConfig.ts"), /defaultTheme:\s*"light"/);
  const css = read("src/app/globals.css");
  assert.match(css, /html\[data-theme="light"\]:root/);
  assert.match(css, /\.kr-ambient\b/);
  assert.match(css, /backdrop-filter: blur/);
  assert.match(css, /rotateX\(var\(--kr-rb-rx/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
  assert.doesNotMatch(css, /body::before/);
});
