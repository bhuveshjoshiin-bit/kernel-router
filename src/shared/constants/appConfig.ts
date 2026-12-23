import pkg from "../../../package.json" with { type: "json" };

export const APP_CONFIG = {
  name: "KernelRoute",
  // Visible product credit. Upstream attribution remains in LICENSE / NOTICE.
  author: "Y#U",
  description: "AI Gateway for Multi-Provider LLMs",
  version: pkg.version,
};

export const THEME_CONFIG = {
  storageKey: "theme",
  // KernelRoute ships with the luminous porcelain-glass appearance; dark/system stay selectable.
  defaultTheme: "light",
};
