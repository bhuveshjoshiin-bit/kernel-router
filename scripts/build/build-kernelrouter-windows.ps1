#!/usr/bin/env pwsh
# Build KernelRouter Windows installers (NSIS setup .exe + portable .exe).
# Run from PowerShell on a Windows x64 build host:
#   powershell -ExecutionPolicy Bypass -File scripts/build/build-kernelrouter-windows.ps1

$ErrorActionPreference = "Stop"

if (-not ($IsWindows -or $env:OS -eq "Windows_NT")) {
    throw "Windows installers must be built on a Windows host (NSIS and Windows Electron binaries are required)."
}

foreach ($tool in @("node", "npm")) {
    if (-not (Get-Command $tool -ErrorAction SilentlyContinue)) {
        throw "$tool was not found on PATH."
    }
}

$RepoRoot = Resolve-Path (Join-Path $PSScriptRoot "..\..")
Set-Location $RepoRoot

if (-not (Test-Path "node_modules")) {
    Write-Host "Installing root dependencies..."
    npm ci --ignore-scripts
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}

if (-not (Test-Path "electron\node_modules")) {
    Write-Host "Installing Electron build dependencies..."
    Push-Location electron
    try {
        npm ci --ignore-scripts
        if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    } finally {
        Pop-Location
    }
}

Write-Host "Staging private OpenCode runtime for Windows x64..."
node scripts/build/prepare-opencode-runtime.mjs --platform win32 --arch x64
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "Building Next.js standalone and Windows installers..."
npm run build
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Push-Location electron
try {
    npx electron-builder --win --publish never
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
} finally {
    Pop-Location
}

$OutputDir = Join-Path $RepoRoot "electron\dist-electron"
$Artifacts = Get-ChildItem -Path $OutputDir -File -ErrorAction SilentlyContinue |
    Where-Object { $_.Extension -eq ".exe" }

if (-not $Artifacts -or $Artifacts.Count -eq 0) {
    throw "electron-builder finished without producing a Windows .exe under electron\dist-electron."
}

foreach ($artifact in $Artifacts) {
    Write-Host "Built: $($artifact.FullName)"
}
