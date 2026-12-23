import pkg from "../../../package.json" with { type: "json" };

export const APP_CONFIG = {
  name: "KernelRouter",
  // Visible product credit. Upstream OmniRoute attribution remains in LICENSE / NOTICE.
  author: "Y#U",
  description: "AI Gateway for Multi-Provider LLMs",
  version: pkg.version,
};

export const THEME_CONFIG = {
  storageKey: "theme",
  // KernelRouter ships with the luminous porcelain-glass appearance; dark/system stay selectable.
  defaultTheme: "light",
};
