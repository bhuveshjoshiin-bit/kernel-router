export interface KernelTokenWindowTotals {
  total: number;
  confirmed: number;
  estimated: number;
  requests: number;
}

export interface KernelTokenTotals extends KernelTokenWindowTotals {
  input: number;
  output: number;
  cacheRead: number;
  cacheCreation: number;
  reasoning: number;
}

export interface KernelTokenDailyPoint extends KernelTokenWindowTotals {
  date: string;
}

export interface KernelTokenProviderStat extends KernelTokenWindowTotals {
  provider: string;
}

export interface KernelTokenModelStat extends KernelTokenWindowTotals {
  provider: string;
  model: string;
}

export interface KernelTokenStats {
  generatedAt: string;
  basis: {
    confirmed: string;
    estimated: string;
    milestoneTarget: number;
  };
  milestone: {
    target: number;
    consumed: number;
    remaining: number;
    percent: number;
  };
  lifetime: KernelTokenTotals;
  today: KernelTokenWindowTotals;
  last7Days: KernelTokenWindowTotals;
  last30Days: KernelTokenWindowTotals;
  daily: KernelTokenDailyPoint[];
  providers: KernelTokenProviderStat[];
  models: KernelTokenModelStat[];
}

function trimTrailingZeros(value: string): string {
  return value.includes(".") ? value.replace(/\.?0+$/, "") : value;
}

/** Compact token display (K/M/B) used in dashboard stat tiles. */
export function formatKernelTokens(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return "0";
  if (value >= 1_000_000_000) return `${trimTrailingZeros((value / 1_000_000_000).toFixed(2))}B`;
  if (value >= 1_000_000) return `${trimTrailingZeros((value / 1_000_000).toFixed(2))}M`;
  if (value >= 1_000) return `${trimTrailingZeros((value / 1_000).toFixed(1))}K`;
  return String(Math.trunc(value));
}

/** Full grouped token count for titles/tooltips. */
export function formatKernelTokensExact(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return "0";
  return Math.trunc(value).toLocaleString("en-US");
}
