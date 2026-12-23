# KernelRouter 3.8.56 packaging release notes

KernelRouter by Y#U — based on OmniRoute by Cheaper Inference (MIT). Upstream attribution and license notices are preserved.

## Added / verified

- Windows Electron packaging targets: NSIS installer + portable `.exe` (x64), desktop/Start Menu shortcuts and uninstaller; reproducible script `scripts/build/build-kernelrouter-windows.ps1`.
- Linux Electron packaging targets: AppImage and DEB (x64 + arm64); reproducible script `scripts/build/build-kernelrouter-linux.sh`.
- Android WebView client scaffold: connects to a local or remote KernelRouter backend, validates/stores only the server URL, restricts cleartext HTTP to loopback/emulator endpoints, supports login on the server page, back/upload/file chooser and retry/server settings.
- Android reproducible build script supports Gradle and a direct SDK-tool fallback (`aapt2` + `javac` + `d8` + `apksigner` + `zip`).

## Build status in this environment

- Android debug APK: **actually built and verified on this Android/Termux device** using the direct SDK-tool path (`dist/KernelRouter-3.8.56-android-debug.apk`, version 3.8.56 / 308056, minSdk 26, targetSdk 34, signed with the local Android debug key and verified with `apksigner`). It is a debug-signed artifact; no release keystore is included.
- Physical-device installation: not automated here because no ADB device was attached; open the APK on the phone or run `adb install` when a device is connected.
- Windows installer/portable: source scripts and CI workflow are present, but no Windows build host was available; no `.exe` was generated or claimed.
- Linux AppImage/DEB: source scripts and CI workflow are present, but no Linux build host was available; no AppImage/DEB was generated or claimed.
- Production Next.js build: not verified on this Android/Termux device due unsupported platform-native optional dependencies (`onnxruntime-node`).

## Security notes

- Do not commit keystores, signing passwords, API keys or tokens.
- Android release APKs remain unsigned until signed with an operator-controlled release key; debug builds use a local debug key only.
- OpenCode `opencode-server` is listed in the dashboard **No Auth** section and uses KernelRouter's private, isolated OpenCode v1.19.6 runtime: desktop builds bundle the SHA-256-verified official asset (or auto-download it in the background at startup) under the KernelRouter data directory, preferred over any system OpenCode install. `OPENCODE_SERVER_BIN` remains the explicit override; Android/Termux never downloads or runs OpenCode.
- No KernelRouter auto-update feed is configured in source; desktop downloads/updates stay disabled until KernelRouter release/npm/Docker repository settings are supplied.
