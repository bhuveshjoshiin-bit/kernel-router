/**
 * Public release-feed configuration for KernelRouter desktop builds.
 *
 * KernelRouter is based on OmniRoute, but it must never send users to the
 * upstream OmniRoute release binaries or auto-update from the upstream feed.
 * Until an operator publishes KernelRouter releases from their own repository,
 * release links are hidden. Set `NEXT_PUBLIC_KERNELROUTER_RELEASE_REPO=owner/repo`
 * at web-build time to enable downloads from that repository; the matching
 * desktop build should configure its own `build.publish` target in
 * `electron/package.json`.
 */

const RELEASE_REPO_PATTERN = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;

export function normalizeKernelRouterReleaseRepo(raw: string | null | undefined): string | null {
  const trimmed = typeof raw === "string" ? raw.trim() : "";
  if (!trimmed || !RELEASE_REPO_PATTERN.test(trimmed)) return null;
  return trimmed;
}

/**
 * Read the repo configured for the browser bundle. Keep the direct
 * `NEXT_PUBLIC_*` property access so Next.js can inline it.
 */
export function getConfiguredKernelRouterReleaseRepo(): string | null {
  return normalizeKernelRouterReleaseRepo(process.env.NEXT_PUBLIC_KERNELROUTER_RELEASE_REPO);
}

/**
 * Server-side/update-check lookup of the configured KernelRouter release repo.
 * Accepts either the public build-time variable or a server-only variable.
 */
export function readKernelRouterReleaseRepoFromEnv(
  env: Record<string, string | undefined> = process.env
): string | null {
  return (
    normalizeKernelRouterReleaseRepo(env.KERNELROUTER_RELEASE_REPO) ??
    normalizeKernelRouterReleaseRepo(env.NEXT_PUBLIC_KERNELROUTER_RELEASE_REPO)
  );
}

const NPM_PACKAGE_PATTERN = /^(?:@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*$/i;

/** Validate an npm package name before it can reach `npm` (win32 shell-joins argv). */
export function normalizeKernelRouterNpmPackage(raw: string | null | undefined): string | null {
  const trimmed = typeof raw === "string" ? raw.trim() : "";
  if (!trimmed || trimmed.length > 214 || !NPM_PACKAGE_PATTERN.test(trimmed)) return null;
  return trimmed;
}

/**
 * Optional npm package configured for KernelRouter CLI updates
 * (`KERNELROUTER_NPM_PACKAGE`). Without it the dashboard never queries the
 * upstream OmniRoute npm package for updates.
 */
export function readKernelRouterNpmPackageFromEnv(
  env: Record<string, string | undefined> = process.env
): string | null {
  return normalizeKernelRouterNpmPackage(env.KERNELROUTER_NPM_PACKAGE);
}

/** True when the operator configured at least one KernelRouter update feed. */
export function hasConfiguredKernelRouterUpdateSource(
  env: Record<string, string | undefined> = process.env
): boolean {
  return Boolean(readKernelRouterReleaseRepoFromEnv(env) || readKernelRouterNpmPackageFromEnv(env));
}

const DOCKER_REPOSITORY_PATTERN = /^[a-z0-9][a-z0-9._/-]*$/i;

function normalizeDockerRepository(raw: string | null | undefined): string | null {
  const trimmed = typeof raw === "string" ? raw.trim() : "";
  if (!trimmed || trimmed.length > 255 || !DOCKER_REPOSITORY_PATTERN.test(trimmed)) return null;
  return trimmed;
}

export interface KernelRouterDockerRegistrySource {
  origin: string;
  tokenUrl: string;
  service: string;
  repository: string;
}

/**
 * Docker image registries used to gate the update notice for published-image
 * installs. Upstream OmniRoute registries are never queried by default: an
 * operator opts in with `KERNELROUTER_DOCKER_HUB_REPOSITORY` and/or
 * `KERNELROUTER_GHCR_REPOSITORY` (e.g. `your-org/kernelrouter`).
 */
export function readKernelRouterDockerRegistriesFromEnv(
  env: Record<string, string | undefined> = process.env
): KernelRouterDockerRegistrySource[] {
  const sources: KernelRouterDockerRegistrySource[] = [];
  const hubRepo = normalizeDockerRepository(env.KERNELROUTER_DOCKER_HUB_REPOSITORY);
  if (hubRepo) {
    sources.push({
      origin: "https://registry-1.docker.io",
      tokenUrl: "https://auth.docker.io/token",
      service: "registry.docker.io",
      repository: hubRepo,
    });
  }
  const ghcrRepo = normalizeDockerRepository(env.KERNELROUTER_GHCR_REPOSITORY);
  if (ghcrRepo) {
    sources.push({
      origin: "https://ghcr.io",
      tokenUrl: "https://ghcr.io/token",
      service: "ghcr.io",
      repository: ghcrRepo,
    });
  }
  return sources;
}
