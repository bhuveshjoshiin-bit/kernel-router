#!/usr/bin/env bash
set -euo pipefail

usage() {
  cat <<'EOF'
Usage: scripts/build/build-kernelrouter-android.sh [debug|release]

Builds the KernelRouter Android WebView client APK from packaging/android.

Supported toolchains:
  1. Gradle 8.7+ (or packaging/android/gradlew) with JDK 17+ and Android SDK 34.
  2. Direct SDK tools (no Gradle): javac, aapt2, d8, apksigner, zip and an
     Android platform android.jar (API 34). This is the Termux/Android fallback.
     Set ANDROID_HOME/ANDROID_SDK_ROOT to an SDK root containing
     platforms/android-34/android.jar, or set ANDROID_JAR to the jar path.
     Optional: ANDROID_DEBUG_KEYSTORE (debug signing, default ~/.android/debug.keystore).

Debug output: dist/KernelRouter-<version>-android-debug.apk
Release output (unsigned): dist/KernelRouter-<version>-android-release-unsigned.apk
EOF
}

if [ "$#" -gt 1 ]; then
  echo "ERROR: Too many arguments." >&2
  usage >&2
  exit 2
fi

TARGET="${1:-debug}"
case "$TARGET" in
  -h | --help)
    usage
    exit 0
    ;;
  debug | release) ;;
  *)
    echo "ERROR: Unknown build type '${TARGET}'. Expected 'debug' or 'release'." >&2
    usage >&2
    exit 2
    ;;
esac

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"
PROJECT_DIR="${REPO_ROOT}/packaging/android"

if [ ! -d "$PROJECT_DIR" ]; then
  echo "ERROR: Android project directory was not found: ${PROJECT_DIR}" >&2
  exit 1
fi

# --- Java (JDK 17+) ---
if ! command -v java >/dev/null 2>&1; then
  echo "ERROR: java was not found on PATH. Install JDK 17 and set JAVA_HOME before building." >&2
  exit 1
fi

JAVA_VERSION_OUTPUT="$(java -version 2>&1 || true)"
JAVA_VERSION_LINE="${JAVA_VERSION_OUTPUT%%$'\n'*}"
JAVA_VERSION=""
if [[ "$JAVA_VERSION_LINE" =~ \"([^\"]+)\" ]]; then
  JAVA_VERSION="${BASH_REMATCH[1]}"
fi
JAVA_MAJOR=""
if [ -n "$JAVA_VERSION" ]; then
  case "$JAVA_VERSION" in
    1.*)
      JAVA_MAJOR="${JAVA_VERSION#1.}"
      JAVA_MAJOR="${JAVA_MAJOR%%.*}"
      ;;
    *)
      JAVA_MAJOR="${JAVA_VERSION%%.*}"
      ;;
  esac
fi
if [[ "$JAVA_MAJOR" =~ ^[0-9]+$ ]]; then
  if [ "$JAVA_MAJOR" -lt 17 ]; then
    echo "ERROR: JDK 17 or newer is required (found Java ${JAVA_VERSION}). Set JAVA_HOME to a JDK 17+ installation." >&2
    exit 1
  fi
else
  echo "WARNING: Could not determine the Java version from '${JAVA_VERSION_LINE}'. Continuing; Gradle requires JDK 17+." >&2
fi

# --- Android SDK / platform jar ---
SDK_DIR="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}"
ANDROID_JAR="${ANDROID_JAR:-}"
if [ -z "$ANDROID_JAR" ] && [ -n "$SDK_DIR" ]; then
  ANDROID_JAR="${SDK_DIR}/platforms/android-34/android.jar"
fi
if [ -z "$ANDROID_JAR" ]; then
  echo "ERROR: Neither ANDROID_HOME/ANDROID_SDK_ROOT nor ANDROID_JAR is set. Install Android SDK Platform 34 or point ANDROID_JAR at platforms/android-34/android.jar." >&2
  exit 1
fi
if [ ! -f "$ANDROID_JAR" ]; then
  echo "ERROR: Android SDK Platform 34 android.jar was not found at ${ANDROID_JAR}. Install platforms;android-34 or set ANDROID_JAR." >&2
  exit 1
fi
if [ -n "$SDK_DIR" ] && [ -d "$SDK_DIR" ]; then
  export ANDROID_HOME="$SDK_DIR"
  export ANDROID_SDK_ROOT="$SDK_DIR"
fi

# --- Gradle (packaging/android/gradlew first, then PATH) ---
GRADLE_BIN=""
if [ -x "${PROJECT_DIR}/gradlew" ]; then
  GRADLE_BIN="${PROJECT_DIR}/gradlew"
elif [ -f "${PROJECT_DIR}/gradlew" ]; then
  echo "ERROR: ${PROJECT_DIR}/gradlew exists but is not executable. Run: chmod +x packaging/android/gradlew" >&2
  exit 1
elif command -v gradle >/dev/null 2>&1; then
  GRADLE_BIN="$(command -v gradle)"
fi

if [ -n "$GRADLE_BIN" ]; then
  if [ -z "$SDK_DIR" ] || [ ! -d "$SDK_DIR" ]; then
    echo "ERROR: Android SDK directory is missing. Set ANDROID_HOME or ANDROID_SDK_ROOT for the Gradle build." >&2
    exit 1
  fi
  if [ ! -d "${SDK_DIR}/platforms/android-34" ]; then
    echo "ERROR: Android SDK Platform 34 was not found at ${SDK_DIR}/platforms/android-34. Install it with: sdkmanager \"platforms;android-34\" \"build-tools;34.0.0\"" >&2
    exit 1
  fi
  if [ ! -d "${SDK_DIR}/build-tools" ] || [ -z "$(ls -A "${SDK_DIR}/build-tools" 2>/dev/null)" ]; then
    echo "ERROR: Android SDK build-tools were not found in ${SDK_DIR}/build-tools. Install them with: sdkmanager \"build-tools;34.0.0\"" >&2
    exit 1
  fi

  case "$TARGET" in
    debug)
      TASK="assembleDebug"
      APK_DIR="${PROJECT_DIR}/app/build/outputs/apk/debug"
      ;;
    release)
      TASK="assembleRelease"
      APK_DIR="${PROJECT_DIR}/app/build/outputs/apk/release"
      ;;
  esac

  echo "Building KernelRouter Android ${TARGET} APK (${TASK}) with Gradle..."
  echo "Project: ${PROJECT_DIR}"
  echo "Android SDK: ${SDK_DIR}"
  echo "Gradle: ${GRADLE_BIN}"

  if ! (cd "$PROJECT_DIR" && "$GRADLE_BIN" "$TASK"); then
    echo "ERROR: Gradle ${TASK} failed. Fix the build error above and retry." >&2
    exit 1
  fi

  APK_PATH=""
  if [ -d "$APK_DIR" ]; then
    APK_PATH="$(find "$APK_DIR" -maxdepth 1 -type f -name '*.apk' -print | LC_ALL=C sort | tail -n 1)"
  fi
else
  # Direct SDK-tool fallback for hosts without Gradle (for example Termux on Android).
  for tool in javac aapt2 d8 apksigner zip; do
    if ! command -v "$tool" >/dev/null 2>&1; then
      echo "ERROR: Gradle was not found and direct-toolchain dependency '${tool}' is missing. Install Gradle 8.7+ or the Android build tools (aapt2, d8, apksigner, zip)." >&2
      exit 1
    fi
  done
  if [ "$TARGET" = "debug" ] && ! command -v keytool >/dev/null 2>&1; then
    echo "ERROR: keytool was not found (needed to create the local Android debug keystore)." >&2
    exit 1
  fi

  if command -v node >/dev/null 2>&1; then
    VERSION="$(node -p "require('${REPO_ROOT}/package.json').version")"
  else
    VERSION="$(sed -n 's/^[[:space:]]*"version":[[:space:]]*"\([^"]*\)".*/\1/p' "${REPO_ROOT}/package.json" | head -n 1)"
  fi
  if [ -z "$VERSION" ]; then
    echo "ERROR: Could not determine KernelRouter version from package.json." >&2
    exit 1
  fi
  IFS='.' read -r V_MAJOR V_MINOR V_PATCH <<EOF_VERSION
${VERSION}
EOF_VERSION
  if ! [[ "${V_MAJOR:-}" =~ ^[0-9]+$ && "${V_MINOR:-}" =~ ^[0-9]+$ && "${V_PATCH:-}" =~ ^[0-9]+$ ]]; then
    echo "ERROR: package.json version '${VERSION}' is not a plain major.minor.patch version." >&2
    exit 1
  fi
  VERSION_CODE=$((10#$V_MAJOR * 100000 + 10#$V_MINOR * 1000 + 10#$V_PATCH))

  BUILD_DIR="${PROJECT_DIR}/build/direct-${TARGET}"
  rm -rf "$BUILD_DIR"
  mkdir -p "$BUILD_DIR/gen" "$BUILD_DIR/classes" "$BUILD_DIR/dex" "$BUILD_DIR/compiled"
  sed 's#<manifest xmlns:android="http://schemas.android.com/apk/res/android">#<manifest xmlns:android="http://schemas.android.com/apk/res/android" package="com.kernelrouter.android">#' \
    "${PROJECT_DIR}/app/src/main/AndroidManifest.xml" > "${BUILD_DIR}/AndroidManifest.xml"

  echo "Building KernelRouter Android ${TARGET} APK (direct SDK tools, no Gradle)..."
  echo "Project: ${PROJECT_DIR}"
  echo "Platform jar: ${ANDROID_JAR}"
  echo "Version: ${VERSION} (${VERSION_CODE})"

  aapt2 compile --dir "${PROJECT_DIR}/app/src/main/res" -o "${BUILD_DIR}/compiled/res.zip"
  aapt2 link \
    -o "${BUILD_DIR}/app-res.apk" \
    -I "${ANDROID_JAR}" \
    --manifest "${BUILD_DIR}/AndroidManifest.xml" \
    "${BUILD_DIR}/compiled/res.zip" \
    --java "${BUILD_DIR}/gen" \
    --min-sdk-version 26 \
    --target-sdk-version 34 \
    --version-code "$VERSION_CODE" \
    --version-name "$VERSION"

  mapfile -t JAVA_SOURCES < <(find "${BUILD_DIR}/gen" "${PROJECT_DIR}/app/src/main/java" -type f -name '*.java' -print)
  if [ "${#JAVA_SOURCES[@]}" -eq 0 ]; then
    echo "ERROR: No Java sources found for the Android app." >&2
    exit 1
  fi
  javac --release 17 -cp "$ANDROID_JAR" -d "${BUILD_DIR}/classes" "${JAVA_SOURCES[@]}"

  mapfile -t CLASS_FILES < <(find "${BUILD_DIR}/classes" -type f -name '*.class' -print)
  if [ "${#CLASS_FILES[@]}" -eq 0 ]; then
    echo "ERROR: javac produced no class files." >&2
    exit 1
  fi
  d8 --lib "$ANDROID_JAR" --min-api 26 --output "${BUILD_DIR}/dex" "${CLASS_FILES[@]}"

  cp "${BUILD_DIR}/app-res.apk" "${BUILD_DIR}/app-unsigned.apk"
  (cd "${BUILD_DIR}/dex" && zip -q -j "${BUILD_DIR}/app-unsigned.apk" classes.dex)

  if [ "$TARGET" = "debug" ]; then
    KEYSTORE="${ANDROID_DEBUG_KEYSTORE:-${HOME}/.android/debug.keystore}"
    mkdir -p "$(dirname "$KEYSTORE")"
    if [ ! -f "$KEYSTORE" ]; then
      keytool -genkeypair \
        -keystore "$KEYSTORE" \
        -storepass android \
        -keypass android \
        -alias androiddebugkey \
        -keyalg RSA \
        -keysize 2048 \
        -validity 10000 \
        -dname "CN=Android Debug,O=Android,C=US" >/dev/null 2>&1
    fi
    mkdir -p "${REPO_ROOT}/dist"
    APK_PATH="${REPO_ROOT}/dist/KernelRouter-${VERSION}-android-debug.apk"
    apksigner sign \
      --ks "$KEYSTORE" \
      --ks-key-alias androiddebugkey \
      --ks-pass pass:android \
      --key-pass pass:android \
      --out "$APK_PATH" \
      "${BUILD_DIR}/app-unsigned.apk"
    apksigner verify "$APK_PATH"
  else
    mkdir -p "${REPO_ROOT}/dist"
    APK_PATH="${REPO_ROOT}/dist/KernelRouter-${VERSION}-android-release-unsigned.apk"
    cp "${BUILD_DIR}/app-unsigned.apk" "$APK_PATH"
  fi
  aapt2 dump badging "$APK_PATH" >/dev/null
fi

if [ -z "$APK_PATH" ] || [ ! -f "$APK_PATH" ]; then
  echo "ERROR: Android build finished, but no APK was produced." >&2
  exit 1
fi

echo "APK built: ${APK_PATH}"
if [ "$TARGET" = "release" ]; then
  echo "Note: release APK is unsigned unless you sign it with your own release keystore; sign it before installing/distributing."
fi
