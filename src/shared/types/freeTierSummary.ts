import type { FreeModelBudget, FreeModelTotals } from "@omniroute/open-sse/config/freeModelCatalog";

export interface FreeTierSummarySource {
  kind: "release" | "radar";
  version: string | null;
  generatedAt: string | null;
  servedAt: string;
}

export interface FreeTierSummaryRowSum {
  method: "row-sum-v1";
  liveTokens: number;
  retiredTokens: number;
  totalTokens: number;
  retiredShare: number;
}

export interface FreeTierActivePromotions {
  tokens: number;
  count: number;
  nextExpiry: string | null;
  asOf: string;
}

export interface FreeTierPriceReference {
  yearlyUsd: number;
  lifetimeUsd: number;
  checkedAt: string;
}

export interface FreeTierSummaryRow extends Omit<FreeModelBudget, "eligibilityGate" | "gates"> {
  eligibilityGate?: FreeModelBudget["eligibilityGate"] | "other";
  gates?: Array<NonNullable<FreeModelBudget["gates"]>[number] | "other">;
  enabled?: boolean;
  inRelease: boolean;
  routable: boolean;
}

export interface FreeTierSummary extends Omit<FreeModelTotals, "perModel"> {
  perModel: FreeTierSummaryRow[];
  usedThisMonth: number | null;
  remaining: number | null;
  /** Active provider IDs connected in this instance; null when unauthenticated. */
  connectedProviders: string[] | null;
  /** Free-tier catalog allowance for those connected providers; null when unauthenticated. */
  connectedRealTokens: number | null;
  /** configured allowance minus local usage this month; null when unauthenticated. */
  connectedRemaining: number | null;
  /**
   * Connected providers whose free tiers are permanently free without a published
   * token cap (counted apart from the numeric allowance); null when unauthenticated.
   */
  connectedUnlimitedProviders: string[] | null;
  catalogUpdatedAt: string | null;
  catalogSource: "baseline" | "radar-overlay";
  noCredentialProviders: string[];
  source: FreeTierSummarySource;
  rowSum: FreeTierSummaryRowSum;
  rowSumSource: FreeTierSummarySource["kind"];
  realTokens: number;
  socialGatedTokens: number;
  activePromotions: FreeTierActivePromotions | null;
  priceReference: FreeTierPriceReference | null;
}
