#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"

if [ "$(uname -s)" != "Linux" ]; then
  echo "ERROR: Linux installers must be built on a Linux host (AppImage/DEB packaging uses Linux tools)." >&2
  exit 1
fi

for tool in node npm; do
  if ! command -v "$tool" >/dev/null 2>&1; then
    echo "ERROR: ${tool} was not found on PATH." >&2
    exit 1
  fi
done

cd "$REPO_ROOT"

HOST_ARCH="$(uname -m)"
case "$HOST_ARCH" in
  x86_64|amd64) ARCH="x64" ;;
  aarch64|arm64) ARCH="arm64" ;;
  *) echo "ERROR: unsupported Linux build architecture: ${HOST_ARCH}" >&2; exit 1 ;;
esac

if [ ! -d node_modules ]; then
  echo "Installing root dependencies..."
  npm ci --ignore-scripts
fi

if [ ! -d electron/node_modules ]; then
  echo "Installing Electron build dependencies..."
  (cd electron && npm ci --ignore-scripts)
fi

echo "Staging private OpenCode runtime for Linux ${ARCH}..."
node scripts/build/prepare-opencode-runtime.mjs --platform linux --arch "${ARCH}"

echo "Building Next.js standalone and Linux installers (AppImage + DEB)..."
npm run build
(cd electron && npx electron-builder --linux --publish never)

echo "Checking generated Linux artifacts..."
mapfile -t ARTIFACTS < <(find "${REPO_ROOT}/electron/dist-electron" -maxdepth 1 -type f \( -name '*.AppImage' -o -name '*.deb' \) -print | LC_ALL=C sort)
if [ "${#ARTIFACTS[@]}" -eq 0 ]; then
  echo "ERROR: electron-builder finished without producing an AppImage or DEB under electron/dist-electron." >&2
  exit 1
fi

for artifact in "${ARTIFACTS[@]}"; do
  echo "Built: ${artifact}"
done
