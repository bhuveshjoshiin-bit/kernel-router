import type { MetadataRoute } from "next";
import { APP_CONFIG } from "@/shared/constants/appConfig";
import { PWA_THEME_COLORS } from "@/shared/constants/pwaThemeColors";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: `${APP_CONFIG.name} AI Gateway`,
    short_name: APP_CONFIG.name,
    description: `${APP_CONFIG.name} by ${APP_CONFIG.author} is an AI gateway for multi-provider LLMs. One endpoint for all your AI providers.`,
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    orientation: "any",
    // The manifest holds one colour: the default (Editions) light background. It is fetched
    // once per install, without the visitor's palette (stored in localStorage, not a cookie), so
    // it can't follow Classic; the live viewport theme-color in layout.tsx does, per mode.
    background_color: PWA_THEME_COLORS.light,
    theme_color: PWA_THEME_COLORS.light,
    categories: ["developer-tools", "productivity", "utilities"],
    lang: "en",
    dir: "ltr",
    prefer_related_applications: false,
    icons: [
      {
        src: "/favicon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
      {
        src: "/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any maskable",
      },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
      {
        src: "/apple-touch-icon.png",
        sizes: "180x180",
        type: "image/png",
      },
    ],
    screenshots: [
      {
        src: "/screenshots/dashboard.png",
        sizes: "1280x720",
        type: "image/png",
        form_factor: "wide",
        label: "KernelRouter Dashboard",
      },
    ],
  };
}
