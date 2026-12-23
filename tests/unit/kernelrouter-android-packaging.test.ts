import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const REPO_ROOT = path.join(import.meta.dirname, "..", "..");
const ANDROID_ROOT = path.join(REPO_ROOT, "packaging", "android");
const MANIFEST_PATH = path.join(ANDROID_ROOT, "app", "src", "main", "AndroidManifest.xml");
const MAIN_ACTIVITY_PATH = path.join(
  ANDROID_ROOT,
  "app",
  "src",
  "main",
  "java",
  "com",
  "kernelrouter",
  "android",
  "MainActivity.java"
);
const STRINGS_PATH = path.join(ANDROID_ROOT, "app", "src", "main", "res", "values", "strings.xml");
const LAYOUT_PATH = path.join(
  ANDROID_ROOT,
  "app",
  "src",
  "main",
  "res",
  "layout",
  "activity_main.xml"
);
const NETWORK_SECURITY_PATH = path.join(
  ANDROID_ROOT,
  "app",
  "src",
  "main",
  "res",
  "xml",
  "network_security_config.xml"
);
const README_PATH = path.join(ANDROID_ROOT, "README.md");
const BUILD_SCRIPT_PATH = path.join(REPO_ROOT, "scripts", "build", "build-kernelrouter-android.sh");

function read(filePath: string): string {
  return fs.readFileSync(filePath, "utf8");
}

test("KernelRouter Android packaging files exist", () => {
  const requiredFiles = [
    path.join(ANDROID_ROOT, "settings.gradle"),
    path.join(ANDROID_ROOT, "build.gradle"),
    path.join(ANDROID_ROOT, "gradle.properties"),
    path.join(ANDROID_ROOT, ".gitignore"),
    path.join(ANDROID_ROOT, "app", "build.gradle"),
    path.join(ANDROID_ROOT, "app", "proguard-rules.pro"),
    MANIFEST_PATH,
    MAIN_ACTIVITY_PATH,
    LAYOUT_PATH,
    STRINGS_PATH,
    path.join(ANDROID_ROOT, "app", "src", "main", "res", "values", "colors.xml"),
    path.join(ANDROID_ROOT, "app", "src", "main", "res", "values", "themes.xml"),
    NETWORK_SECURITY_PATH,
    path.join(
      ANDROID_ROOT,
      "app",
      "src",
      "main",
      "res",
      "drawable-nodpi",
      "ic_launcher_foreground.png"
    ),
    path.join(ANDROID_ROOT, "app", "src", "main", "res", "drawable", "ic_launcher_background.xml"),
    path.join(ANDROID_ROOT, "app", "src", "main", "res", "mipmap-anydpi-v26", "ic_launcher.xml"),
    path.join(
      ANDROID_ROOT,
      "app",
      "src",
      "main",
      "res",
      "mipmap-anydpi-v26",
      "ic_launcher_round.xml"
    ),
    path.join(ANDROID_ROOT, "app", "src", "main", "res", "mipmap-mdpi", "ic_launcher.png"),
    path.join(ANDROID_ROOT, "app", "src", "main", "res", "mipmap-hdpi", "ic_launcher.png"),
    path.join(ANDROID_ROOT, "app", "src", "main", "res", "mipmap-xhdpi", "ic_launcher.png"),
    path.join(ANDROID_ROOT, "app", "src", "main", "res", "mipmap-xxhdpi", "ic_launcher.png"),
    path.join(ANDROID_ROOT, "app", "src", "main", "res", "mipmap-xxxhdpi", "ic_launcher.png"),
    path.join(ANDROID_ROOT, "app", "src", "main", "res", "mipmap-mdpi", "ic_launcher_round.png"),
    path.join(ANDROID_ROOT, "app", "src", "main", "res", "mipmap-xxxhdpi", "ic_launcher_round.png"),
    README_PATH,
    BUILD_SCRIPT_PATH,
  ];

  for (const filePath of requiredFiles) {
    assert.ok(fs.existsSync(filePath), `expected packaging file to exist: ${filePath}`);
    assert.ok(fs.statSync(filePath).isFile(), `expected a regular file: ${filePath}`);
  }
});

test("Android manifest declares Internet permission, exported launcher, and network config", () => {
  const manifest = read(MANIFEST_PATH);

  assert.match(
    manifest,
    /<uses-permission\s+android:name="android\.permission\.INTERNET"\s*\/>/,
    "manifest must request android.permission.INTERNET"
  );
  assert.match(
    manifest,
    /android:networkSecurityConfig="@xml\/network_security_config"/,
    "manifest must reference the restricted network security config"
  );
  assert.match(
    manifest,
    /android:usesCleartextTraffic="false"/,
    "manifest must not enable global cleartext traffic"
  );
  assert.doesNotMatch(
    manifest,
    /android:usesCleartextTraffic="true"/,
    "global cleartext traffic must stay disabled"
  );
  assert.match(manifest, /android:label="@string\/app_name"/, "app label must be KernelRouter");

  const activityMatch = manifest.match(/<activity\b[\s\S]*?<\/activity>/);
  assert.ok(activityMatch, "manifest must declare the launcher activity");
  const activity = activityMatch[0];
  assert.match(activity, /android:name="\.MainActivity"/);
  assert.match(activity, /android:exported="true"/, "launcher activity must be exported");
  assert.match(activity, /android:name="android\.intent\.action\.MAIN"/);
  assert.match(activity, /android:name="android\.intent\.category\.LAUNCHER"/);

  const strings = read(STRINGS_PATH);
  assert.match(
    strings,
    /<string name="app_name">KernelRouter<\/string>/,
    "app label resource must be KernelRouter"
  );
  assert.match(strings, /<string name="setup_byline">by Y#U<\/string>/);
});

test("network security config limits cleartext HTTP to local loopback endpoints", () => {
  const config = read(NETWORK_SECURITY_PATH);

  assert.match(
    config,
    /<base-config\s+cleartextTrafficPermitted="false"/,
    "cleartext must be denied by the base config"
  );
  assert.doesNotMatch(
    config,
    /<base-config\s+cleartextTrafficPermitted="true"/,
    "cleartext must never be enabled globally"
  );

  const domainConfigMatch = config.match(
    /<domain-config\s+cleartextTrafficPermitted="true">([\s\S]*?)<\/domain-config>/
  );
  assert.ok(domainConfigMatch, "expected a scoped cleartext domain-config block");
  const scopedDomains = domainConfigMatch[1];
  for (const host of ["localhost", "127.0.0.1", "10.0.2.2"]) {
    assert.match(
      scopedDomains,
      new RegExp(`<domain[^>]*>${host.replaceAll(".", "\\.")}</domain>`),
      `local cleartext exception must include ${host}`
    );
  }
});

test("MainActivity implements setup, validated storage, WebView features, and error handling", () => {
  const activity = read(MAIN_ACTIVITY_PATH);

  assert.match(activity, /getSharedPreferences\(/);
  assert.match(activity, /putString\(KEY_SERVER_URL, normalized\)/);
  assert.match(activity, /setJavaScriptEnabled\(true\)/);
  assert.match(activity, /setDomStorageEnabled\(true\)/);
  assert.match(activity, /setAllowFileAccess\(false\)/);
  assert.match(activity, /setMixedContentMode\(WebSettings\.MIXED_CONTENT_NEVER_ALLOW\)/);
  assert.match(activity, /KernelRouter-Android/);
  assert.match(activity, /setUserAgentString\(/);
  assert.match(activity, /normalizeServerUrl\(/);
  assert.match(activity, /"http"\.equals\(scheme\)/);
  assert.match(activity, /"https"\.equals\(scheme\)/);
  assert.match(activity, /URISyntaxException/);
  assert.match(activity, /onReceivedError\(/);
  assert.match(activity, /shouldOverrideUrlLoading\(/);
  assert.match(activity, /Intent\.ACTION_VIEW/);
  assert.match(activity, /canGoBack\(\)/);
  assert.match(activity, /onBackPressed\(/);
  assert.match(activity, /onShowFileChooser\(/);
  assert.match(activity, /retryConnection\(/);
  assert.match(activity, /openServerSettings\(/);

  assert.doesNotMatch(
    activity,
    /setRequestProperty\s*\(\s*"Authorization"/i,
    "the client must not inject Authorization headers"
  );
  assert.doesNotMatch(activity, /"Bearer\s/, "the client must not embed bearer tokens");

  const strings = read(STRINGS_PATH);
  const layout = read(LAYOUT_PATH);
  assert.match(strings, /http:\/\/10\.0\.2\.2:20128/);
  assert.match(strings, /http:\/\/127\.0\.0\.1:20128/);
  assert.match(
    layout,
    /android:id="@\+id\/server_url_input"[\s\S]*?android:text="@string\/default_server_url"/,
    "server URL field must be prefilled with the emulator loopback default"
  );
});

test("Gradle project is minimal, uses framework-only Java 17 config, and ignores artifacts", () => {
  const settings = read(path.join(ANDROID_ROOT, "settings.gradle"));
  const rootBuild = read(path.join(ANDROID_ROOT, "build.gradle"));
  const appBuild = read(path.join(ANDROID_ROOT, "app", "build.gradle"));
  const gradleProperties = read(path.join(ANDROID_ROOT, "gradle.properties"));
  const gitignore = read(path.join(ANDROID_ROOT, ".gitignore"));

  assert.match(settings, /include ":app"/);
  assert.match(rootBuild, /com\.android\.application/);
  assert.match(appBuild, /namespace "com\.kernelrouter\.android"/);
  assert.match(appBuild, /applicationId "com\.kernelrouter\.android"/);
  assert.match(appBuild, /compileSdk 34/);
  assert.match(appBuild, /minSdk 26/);
  assert.match(appBuild, /JavaVersion\.VERSION_17/);
  assert.doesNotMatch(appBuild, /kotlin/i, "project should not require the Kotlin plugin");
  assert.doesNotMatch(
    appBuild,
    /^\s*implementation\s+["']/m,
    "app should not pull third-party or AndroidX libraries"
  );
  assert.match(gradleProperties, /android\.useAndroidX=false/);

  for (const ignored of ["local.properties", "**/build/", "*.apk", "*.jks", "*.keystore"]) {
    assert.ok(gitignore.includes(ignored), `packaging/android/.gitignore must ignore ${ignored}`);
  }

  const adaptiveIcon = read(
    path.join(ANDROID_ROOT, "app", "src", "main", "res", "mipmap-anydpi-v26", "ic_launcher.xml")
  );
  assert.match(adaptiveIcon, /@drawable\/ic_launcher_background/);
  assert.match(adaptiveIcon, /@drawable\/ic_launcher_foreground/);

  const colors = read(
    path.join(ANDROID_ROOT, "app", "src", "main", "res", "values", "colors.xml")
  );
  assert.match(colors, /<color name="brand_background">#000004<\/color>/);
  assert.match(colors, /<color name="ic_launcher_background">#000004<\/color>/);
  const background = read(
    path.join(ANDROID_ROOT, "app", "src", "main", "res", "drawable", "ic_launcher_background.xml")
  );
  assert.doesNotMatch(
    background,
    /M0,54L54,0L108,54L54,108Z/,
    "launcher background must not keep the old diamond placeholder"
  );
});

test("README documents setup, prerequisites, build commands, signing, attribution, and build status", () => {
  const readme = read(README_PATH);

  assert.match(readme, /not an embedded server/i);
  assert.match(readme, /JDK 17/);
  assert.match(readme, /Android SDK/);
  assert.match(readme, /Gradle 8\.7/);
  assert.match(readme, /assembleDebug/);
  assert.match(readme, /assembleRelease/);
  assert.match(readme, /build-kernelrouter-android\.sh debug/);
  assert.match(readme, /build-kernelrouter-android\.sh release/);
  assert.match(readme, /app-debug\.apk/);
  assert.match(readme, /app-release-unsigned\.apk/);
  assert.match(readme, /signing/i);
  assert.match(readme, /keystore/i);
  assert.match(readme, /No `\.apk` artifact is committed or checked in/);
  assert.match(readme, /Direct SDK-tool build/);
  assert.match(readme, /ANDROID_HOME=/);
  assert.match(readme, /aapt2/);
  assert.match(readme, /apksigner/);
  assert.match(readme, /Android SDK\s+Platform 34/);
  assert.match(readme, /by Y#U/);
  assert.match(readme, /MIT License/);
  assert.match(readme, /OmniRoute/);
  assert.match(readme, /10\.0\.2\.2:20128/);
  assert.match(readme, /127\.0\.0\.1:20128/);
  assert.doesNotMatch(readme, /APK built successfully/i);
});

test("build script is executable, checks prerequisites, and never fabricates an APK", () => {
  const script = read(BUILD_SCRIPT_PATH);
  const mode = fs.statSync(BUILD_SCRIPT_PATH).mode;

  assert.notEqual(mode & 0o111, 0, "build script must be executable");
  assert.match(script, /^#!\/usr\/bin\/env bash/);
  assert.match(script, /set -euo pipefail/);
  assert.match(script, /command -v java/);
  assert.match(script, /ANDROID_HOME/);
  assert.match(script, /ANDROID_SDK_ROOT/);
  assert.match(script, /platforms\/android-34/);
  assert.match(script, /packaging\/android/);
  assert.match(script, /gradlew/);
  assert.match(script, /command -v gradle/);
  assert.match(script, /assembleDebug/);
  assert.match(script, /assembleRelease/);
  assert.match(script, /exit 1/);
  assert.match(script, /for tool in javac aapt2 d8 apksigner zip/);
  assert.match(script, /aapt2 compile --dir/);
  assert.match(script, /d8 --lib/);
  assert.match(script, /apksigner sign/);
  assert.match(script, /ANDROID_JAR/);
  assert.match(script, /\[ ! -f "\$APK_PATH" \]/);
  assert.match(script, /no APK was produced/);

  assert.doesNotMatch(script, /\btouch\b[^\n]*\.apk/, "script must not create fake APK files");
  assert.doesNotMatch(
    script,
    /echo[^\n]*>\s*[^\n]*\.apk/,
    "script must not redirect output into fake APK files"
  );
  const builtMessageIndex = script.indexOf('echo "APK built:');
  const apkCheckIndex = script.indexOf('if [ -z "$APK_PATH" ]');
  assert.ok(
    builtMessageIndex > apkCheckIndex && apkCheckIndex !== -1,
    "success message must only appear after verifying the APK exists"
  );
});
