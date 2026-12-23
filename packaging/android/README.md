# KernelRouter for Android

KernelRouter for Android — by Y#U — is a minimal Android WebView client for a
KernelRouter server that the operator runs separately.

**This app is not an embedded server.** It does not run KernelRouter/OmniRoute on
the device, does not ship API keys or tokens, and does not inject credentials into
requests. The app stores only the server base URL in `SharedPreferences` and lets
you sign in through the server's own dashboard/login page if authentication is
enabled.

Upstream attribution: KernelRouter is based on OmniRoute, which is distributed
under the MIT License. See the repository-root `LICENSE` and
`THIRD_PARTY_NOTICES.md` for upstream copyright and license details.

## Project layout

```text
packaging/android/
├── settings.gradle
├── build.gradle
├── gradle.properties
├── app/
│   ├── build.gradle
│   ├── proguard-rules.pro
│   └── src/main/
│       ├── AndroidManifest.xml
│       ├── java/com/kernelrouter/android/MainActivity.java
│       └── res/
│           ├── drawable/ (vector launcher foreground/background)
│           ├── layout/activity_main.xml
│           ├── mipmap-anydpi-v26/ (adaptive launcher icons)
│           ├── values/ (strings, colors, theme)
│           └── xml/network_security_config.xml
└── README.md
```

The project deliberately uses plain Android framework APIs (no AndroidX or
third-party libraries) and Java, so it builds with only the Android SDK and the
Android Gradle Plugin:

- `compileSdk` / `targetSdk` 34, `minSdk` 26 (Android 8.0+)
- Android Gradle Plugin 8.5.2 (requires Gradle 8.7+ and JDK 17)
- `WebView` with JavaScript and DOM storage enabled, file chooser support for
  uploads, an external-browser handler for off-origin links, WebView back-history
  navigation, an offline/error screen with Retry and Change server URL actions,
  and a `KernelRouter-Android` User-Agent suffix.
- Cleartext HTTP is disabled in `network_security_config.xml` except for
  `localhost`, `127.0.0.1`, and `10.0.2.2` (the Android emulator alias for the
  host loopback). Use HTTPS for every other host. To test a physical device over
  plain HTTP on a LAN, explicitly add that development machine's private IP as a
  `<domain>` entry in `res/xml/network_security_config.xml`.
- The setup screen validates that the server URL is `http://` or `https://`,
  rejects embedded credentials/query/fragment, and pre-fills
  `http://10.0.2.2:20128` (emulator loopback to the host server's default port).
  For a physical device on USB, run `adb reverse tcp:20128 tcp:20128` and use
  `http://127.0.0.1:20128`. Use the overflow menu **Server settings** (or the
  error screen's **Change server URL** button) to switch servers later.

## Prerequisites

- **JDK 17** on `PATH` or via `JAVA_HOME`.
- **Android SDK** with:
  - Platform `android-34` (`platforms;android-34`)
  - Build-Tools `34.0.0` (`build-tools;34.0.0`)
  - Accepted licenses (`sdkmanager --licenses`)
  - Exported as `ANDROID_HOME` or `ANDROID_SDK_ROOT`.
- **Gradle 8.7 or newer** on `PATH`, or an executable `packaging/android/gradlew`.
  No Gradle wrapper JAR is committed here; if you want a wrapper, generate it
  locally from a machine with Gradle installed:

  ```bash
  cd packaging/android
  gradle wrapper --gradle-version 8.7
  ```

## Build

From the repository root:

```bash
./scripts/build/build-kernelrouter-android.sh debug
./scripts/build/build-kernelrouter-android.sh release
```

Or invoke Gradle directly:

```bash
cd packaging/android
gradle assembleDebug
gradle assembleRelease
# after generating a wrapper locally: ./gradlew assembleDebug
```

The build script checks for JDK 17+, `ANDROID_HOME`/`ANDROID_SDK_ROOT` with
Platform 34 and build-tools, and uses `packaging/android/gradlew` when present
or `gradle` from `PATH`. It fails with actionable errors when a prerequisite is
missing, and only reports an APK path after Gradle exits successfully and an
actual `.apk` file exists on disk.

Expected outputs (never committed):

- Debug: `packaging/android/app/build/outputs/apk/debug/app-debug.apk`
  (debug-signed automatically with the local Android debug keystore).
- Release: `packaging/android/app/build/outputs/apk/release/app-release-unsigned.apk`
  until you configure release signing.

## Direct SDK-tool build (no Gradle; Termux/Android hosts)

The build script also supports a direct toolchain for machines without Gradle. It
requires JDK 17+, `javac`, `aapt2`, `d8`, `apksigner`, `zip`, and an Android SDK
Platform 34 `android.jar` (`$ANDROID_HOME/platforms/android-34/android.jar` or
`ANDROID_JAR`):

```bash
ANDROID_HOME=/path/to/android-sdk bash scripts/build/build-kernelrouter-android.sh debug
```

Debug output is written to `dist/KernelRouter-<version>-android-debug.apk` and
signed with the local debug keystore (`~/.android/debug.keystore`, override with
`ANDROID_DEBUG_KEYSTORE`). Release output is written to
`dist/KernelRouter-<version>-android-release-unsigned.apk` and must be signed
with an operator-controlled release key before distribution. The direct path
compiles resources with `aapt2`, Java with `javac --release 17`, dex with `d8`,
and verifies the APK with `apksigner`/`aapt2`.

## Current build status

A debug APK can be produced on this Android/Termux host through the direct
SDK-tool path once Platform 34 `android.jar` is available; Win32/Linux desktop
installers and a release-signed APK still require the matching host toolchains
and signing keys. No `.apk` artifact is committed or checked in; generated APKs
live under the git-ignored `dist/` directory. Do not claim a release build or
physical-device installation unless that step was actually performed and
verified.

## Release signing

Debug builds are signed automatically by the Android debug keystore. Release
builds stay unsigned because keystores and passwords must never be committed to
the repository. To distribute a release build:

1. Generate a keystore **outside** the repository, for example:

   ```bash
   mkdir -p ~/.android-keys
   keytool -genkeypair -v \
     -keystore ~/.android-keys/kernelrouter-release.jks \
     -keyalg RSA -keysize 2048 -validity 10000 -alias kernelrouter
   ```

2. Configure a local `signingConfig` in `app/build.gradle` (or use Android
   Studio's signing wizard), loading store/key passwords from environment
   variables or a local `key.properties` file that is already git-ignored.
3. Alternatively, sign the unsigned APK manually with `zipalign` and `apksigner`
   from `$ANDROID_HOME/build-tools/34.0.0/`.

Never commit a keystore, `key.properties`, or passwords.
