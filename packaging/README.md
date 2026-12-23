# KernelRouter packaging and installers

KernelRouter is distributed as **source plus reproducible build scripts**. Generated binaries are intentionally not committed; `dist/` and `electron/dist-electron/` are git-ignored.

| Platform | Build script | Output | Build host requirement |
| --- | --- | --- | --- |
| Windows | `scripts/build/build-kernelrouter-windows.ps1` | NSIS installer `KernelRouter.Setup.<version>.exe` + portable `KernelRouter.exe` | Windows x64, Node 24, npm |
| Linux | `scripts/build/build-kernelrouter-linux.sh` | AppImage + DEB (x64 and arm64 targets) under `electron/dist-electron/` | Linux host, Node 24, npm, AppImage/DEB tooling installed by electron-builder |
| Android | `scripts/build/build-kernelrouter-android.sh debug\|release` | `dist/KernelRouter-<version>-android-debug.apk` or unsigned release APK | JDK 17+, Android SDK Platform 34; Gradle 8.7+ **or** direct SDK tools (`javac`, `aapt2`, `d8`, `apksigner`, `zip`) |
| Server / CLI | `npm ci && npm run setup:dev && npm run dev` (or `npm run build`) | Source runtime | Node 24 on Windows, Linux, macOS or Termux |

Full desktop details are in [`docs/guides/ELECTRON_GUIDE.md`](../docs/guides/ELECTRON_GUIDE.md). Android details, security model and signing are in [`packaging/android/README.md`](android/README.md).

## Reproducible steps

### Windows

```powershell
powershell -ExecutionPolicy Bypass -File scripts/build/build-kernelrouter-windows.ps1
```

The desktop app starts the bundled local KernelRouter server automatically, creates Start Menu/Desktop shortcuts from the NSIS installer, and includes the uninstaller. The portable `.exe` is also produced by the `portable` target in `electron/package.json`.

### Linux

```bash
bash scripts/build/build-kernelrouter-linux.sh
```

The script builds the shared Next.js standalone bundle, then creates Linux AppImage and DEB packages with `electron-builder`. Run on a Linux host; cross-building Windows installers requires a Windows host with NSIS.

### Android

Standard Gradle build:

```bash
bash scripts/build/build-kernelrouter-android.sh debug
bash scripts/build/build-kernelrouter-android.sh release
```

Direct SDK-tool build without Gradle (for example Termux on Android):

```bash
# A platform-34 android.jar must exist at $ANDROID_HOME/platforms/android-34/android.jar
# or be passed through ANDROID_JAR=/path/to/android.jar.
ANDROID_HOME=/path/to/android-sdk bash scripts/build/build-kernelrouter-android.sh debug
```

The direct path compiles resources with `aapt2`, Java with `javac --release 17`, dex with `d8`, signs debug builds with the local debug keystore, verifies the signature with `apksigner`, and writes the APK to `dist/`.

## Private OpenCode runtime

KernelRouter Desktop bundles its own pinned OpenCode v1.19.6 runtime for the
`opencode-server` provider (dashboard **No Auth** section), independent from any system
OpenCode install. The Windows/Linux build scripts run
`node scripts/build/prepare-opencode-runtime.mjs` before Electron packaging; it downloads
only the requested official release asset, verifies the pinned SHA-256 digest, and stages
`.build/opencode-runtime/<version>/` for Electron `extraResources`. At startup the app
copies the bundled runtime into `<DATA_DIR>/opencode/runtime/1.19.6/`, or downloads the
verified official asset in the background if it was not bundled. Set
`KERNELROUTER_SKIP_OPENCODE_DOWNLOAD=1` to disable the startup download. Android/Termux
and the Android APK never download or run OpenCode.

## Version management

The root `package.json` version (`3.8.56`) is the single source of truth for KernelRouter releases. `electron/package.json` uses the same version. The Android direct build derives `versionName` from root `package.json` and computes `versionCode` as `major * 100000 + minor * 1000 + patch` (`3.8.56` → `308056`); update `packaging/android/app/build.gradle` to match when bumping versions.

## Dependency documentation

- Node.js: `engines.node` in root `package.json` (Node 24 tested).
- Root install: `npm ci --ignore-scripts` (lockfile has no install hooks to execute).
- Electron workspace: `npm ci --ignore-scripts` inside `electron/`, then `electron-builder` downloads the host platform Electron runtime.
- Android: JDK 17+; Android SDK Platform 34; Gradle 8.7+ with Android Gradle Plugin 8.5.2, or the direct SDK tools listed above. No AndroidX/third-party libraries are required by the client.
- Native optional dependencies: `onnxruntime-node` is desktop/server platform-specific and does not support Android/Termux hosts; a production Next.js build cannot be verified on an Android/Termux device without them.

## Release notes

See [`RELEASE_NOTES.md`](RELEASE_NOTES.md). Never claim a platform artifact exists unless the build actually produced and verified it.
