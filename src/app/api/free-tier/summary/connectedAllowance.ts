import { computePublicFreeHeadline } from "@omniroute/open-sse/config/freeModelCatalog.ts";
import type { BudgetEntry } from "./toBudgetEntry";
import { hasKnownGates } from "./toBudgetEntry";

/**
 * Free-tier allowance for the providers the operator actually connected.
 * The public catalog headline spans every catalogued provider, which is not
 * the same as what this instance can use before any provider is configured.
 */
export function computeConnectedAllowance(
  entries: BudgetEntry[] | undefined,
  connectedProviders: readonly string[],
  usedThisMonth: number
): {
  connectedRealTokens: number;
  connectedRemaining: number;
  connectedUnlimitedProviders: string[];
} {
  const providerSet = new Set(connectedProviders);
  const connectedEntries = entries?.filter((entry) => providerSet.has(entry.provider));
  const headline = computePublicFreeHeadline({
    entries: connectedEntries?.filter(hasKnownGates),
  });
  const connectedRealTokens = headline.steadyRecurringTokens;
  return {
    connectedRealTokens,
    connectedRemaining: Math.max(0, connectedRealTokens - usedThisMonth),
    connectedUnlimitedProviders: headline.uncappedProviders,
  };
}
