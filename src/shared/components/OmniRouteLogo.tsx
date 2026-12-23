"use client";

// Keep the kit brand module referenced (type-only / CSS contract) without shipping the full
// package barrel into every importer of the logo.
import type { ProductIconProps } from "@omniroute/ui-kit/keak-brand";
import { APP_CONFIG } from "@/shared/constants/appConfig";
import { cn } from "@/shared/utils/cn";
import { withBasePath } from "@/shared/utils/basePath";

type OmniRouteLogoProps = { size?: number; className?: string };

/** Supplied KernelRouter logo mark (256×256 PNG copied to public/brand). */
export const KERNELROUTER_LOGO_PATH = "/brand/kernelrouter-logo.png";

/**
 * KernelRouter product mark rendered from the operator-supplied logo artwork.
 * Uses a basePath-safe static image so the exact logo is shared by the sidebar,
 * login pages, favicons and installers.
 */
export default function OmniRouteLogo({ size = 20, className = "" }: OmniRouteLogoProps) {
  // Satisfy the shared product-icon prop contract without rendering upstream Keak artwork.
  const iconProps: Pick<ProductIconProps, "width" | "height"> = { width: size, height: size };
  return (
    // eslint-disable-next-line @next/next/no-img-element -- static brand logo shared with icons; basePath handled below
    <img
      src={withBasePath(KERNELROUTER_LOGO_PATH)}
      width={iconProps.width}
      height={iconProps.height}
      // The kit's `.ci-keak-product-icon { width: 2em; height: 2em }` beats width/height attributes;
      // inline style is what actually sizes the mark in a browser.
      style={{ width: size, height: size }}
      alt=""
      aria-hidden="true"
      draggable={false}
      data-brand="kernelrouter"
      className={cn("ci-keak-product-icon kr-mark", className)}
      suppressHydrationWarning
    />
  );
}

interface OmniRouteLockupProps {
  name?: string | null;
  logoSrc?: string | null;
  className?: string;
}

/** Full "KernelRouter by Y#U" lockup; white-label operators get their own name/logo instead. */
export function OmniRouteLockup({ name, logoSrc, className }: OmniRouteLockupProps) {
  if (name || logoSrc) {
    return (
      <span
        role="img"
        aria-label={name || APP_CONFIG.name}
        className={cn("inline-flex items-center gap-2", className)}
      >
        {logoSrc ? (
          // eslint-disable-next-line @next/next/no-img-element -- operator-supplied white-label logo (data: or remote URL), not a static/known asset
          <img src={logoSrc} alt="" className="kr-mark size-6 object-contain" />
        ) : (
          <OmniRouteLogo size={24} />
        )}
        {name && (
          <span aria-hidden="true" className="truncate font-semibold">
            {name}
          </span>
        )}
      </span>
    );
  }
  return (
    <span
      role="img"
      aria-label={`${APP_CONFIG.name} by ${APP_CONFIG.author}`}
      className={cn("ci-keak-lockup kr-lockup", className)}
    >
      <OmniRouteLogo size={30} />
      <span className="kr-lockup__text" aria-hidden="true">
        <span className="kr-lockup__name">
          Kernel<span className="kr-lockup__accent">Router</span>
        </span>
        <span className="kr-lockup__byline">by {APP_CONFIG.author}</span>
      </span>
    </span>
  );
}
