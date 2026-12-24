// @vitest-environment jsdom
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import enMessages from "@/i18n/messages/en.json";

const homeMessages = enMessages.home as Record<string, string>;

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string, values?: Record<string, unknown>) => {
    const message = homeMessages[key];
    if (message === undefined) throw new Error(`missing home message: ${key}`);
    return message.replace(/\{(\w+)\}/g, (_, name) => String(values?.[name]));
  },
}));

import HomeTokenStatsCards from "@/app/(dashboard)/home/HomeTokenStatsCards";

function tokenStats(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    generatedAt: "2026-12-22T12:00:00.000Z",
    basis: {
      confirmed: "Recorded usage rows",
      estimated: "Estimated usage rows",
      milestoneTarget: 10_000_000_000,
    },
    milestone: {
      target: 10_000_000_000,
      consumed: 1_250_000,
      remaining: 9_998_750_000,
      percent: 0.000125,
    },
    lifetime: {
      total: 1_250_000,
      confirmed: 1_000_000,
      estimated: 250_000,
      input: 900_000,
      output: 350_000,
      cacheRead: 100_000,
      cacheCreation: 50_000,
      reasoning: 25_000,
      requests: 42,
    },
    today: { total: 12_000, confirmed: 10_000, estimated: 2_000, requests: 3 },
    last7Days: { total: 120_000, confirmed: 100_000, estimated: 20_000, requests: 12 },
    last30Days: { total: 500_000, confirmed: 450_000, estimated: 50_000, requests: 30 },
    daily: [],
    providers: [],
    models: [],
    ...overrides,
  };
}

function freeTierSummary(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    steadyRecurringTokens: 135_411_000,
    steadyWithRecurringCreditsTokens: 135_411_000,
    firstMonthRealisticTokens: 266_411_000,
    gatedRecurringTokens: 12_016_666,
    socialGatedRecurringTokens: 230_500_000,
    realTokens: 135_411_000,
    usedThisMonth: 1_338_098,
    remaining: 134_072_902,
    connectedProviders: ["groq"],
    connectedRealTokens: 135_411_000,
    connectedRemaining: 134_072_902,
    connectedUnlimitedProviders: [],
    uncappedProviders: ["nvidia", "gemini", "kilo-gateway"],
    modelCount: 416,
    poolCount: 36,
    catalogUpdatedAt: "2026-12-22T00:00:00.000Z",
    catalogSource: "radar-overlay",
    source: {
      kind: "radar",
      version: "2026.12.22.1",
      generatedAt: "2026-12-22T00:00:00.000Z",
      servedAt: "2026-12-22T12:00:00.000Z",
    },
    rowSum: {
      method: "row-sum-v1",
      liveTokens: 680_000_000,
      retiredTokens: 11_000_000_000,
      totalTokens: 11_680_000_000,
      retiredShare: 0.94,
    },
    rowSumSource: "radar",
    perModel: [],
    noCredentialProviders: [],
    activePromotions: null,
    priceReference: null,
    ...overrides,
  };
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status });
}

function routedFetch(overrides: Partial<Record<string, () => Promise<Response>>> = {}) {
  return vi.fn(async (url: string) => {
    if (overrides[url]) return overrides[url]!();
    if (url === "/api/system/token-stats") return jsonResponse(tokenStats());
    if (url === "/api/free-tier/summary") return jsonResponse(freeTierSummary());
    throw new Error(`unexpected request: ${url}`);
  });
}

const containers: Array<{ root: ReturnType<typeof createRoot>; element: HTMLDivElement }> = [];

async function flush() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

async function render() {
  const element = document.createElement("div");
  document.body.appendChild(element);
  const root = createRoot(element);
  act(() => {
    root.render(<HomeTokenStatsCards />);
  });
  containers.push({ root, element });
  await flush();
  return element;
}

describe("HomeTokenStatsCards", () => {
  beforeEach(() => {
    (
      globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
    ).IS_REACT_ACT_ENVIRONMENT = true;
  });

  afterEach(() => {
    for (const { root, element } of containers.splice(0)) {
      act(() => root.unmount());
      element.remove();
    }
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("renders the available-tokens card and six token ledger cards", async () => {
    const fetchMock = routedFetch();
    vi.stubGlobal("fetch", fetchMock);

    const element = await render();

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/system/token-stats",
      expect.objectContaining({ cache: "no-store" })
    );
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/free-tier/summary",
      expect.objectContaining({ cache: "no-store" })
    );
    expect(element.querySelectorAll("[data-testid^='token-stat-']")).toHaveLength(7);
    const available = element.querySelector("[data-testid='token-stat-available']");
    expect(available?.textContent).toContain("Total available tokens");
    expect(available?.textContent).toContain("134.07M");
    expect(available?.textContent).toContain("1.34M used of 135.41M free tokens / month");
    expect(available?.textContent).toContain(
      "Documented free-tier monthly allowance across catalogued providers"
    );
    expect(available?.textContent).toContain("Unlimited access: 3 providers");
    expect(available?.querySelector("[title='134,072,902']")).not.toBeNull();
    expect(available?.querySelector("[role='progressbar']")).not.toBeNull();
    const lifetime = element.querySelector("[data-testid='token-stat-lifetime']");
    expect(lifetime?.textContent).toContain("1.25M");
    expect(lifetime?.textContent).toContain("1M confirmed");
    expect(lifetime?.textContent).toContain("250K estimated");
    expect(lifetime?.textContent).toContain("42 requests");

    const confirmed = element.querySelector("[data-testid='token-stat-confirmed']");
    expect(confirmed?.textContent).toContain("1M");
    expect(confirmed?.textContent).toContain("Estimated: 250K");
    expect(confirmed?.textContent).toContain("Confirmed = provider-reported");

    const milestone = element.querySelector("[data-testid='token-stat-milestone']");
    expect(milestone?.textContent).toContain("10B token milestone");
    expect(milestone?.textContent).toContain("1.25M / 10B");
    expect(milestone?.textContent).toContain("not guaranteed");
    expect(milestone?.querySelector("[role='progressbar']")).not.toBeNull();
  });

  it("shows the documented monthly allowance and unlimited provider count with no connections", async () => {
    vi.stubGlobal(
      "fetch",
      routedFetch({
        "/api/free-tier/summary": async () =>
          jsonResponse(
            freeTierSummary({
              usedThisMonth: 0,
              remaining: 135_411_000,
              connectedProviders: [],
              connectedRealTokens: 0,
              connectedRemaining: 0,
              connectedUnlimitedProviders: [],
              uncappedProviders: ["nvidia", "gemini", "kilo-gateway", "requesty"],
            })
          ),
      })
    );

    const element = await render();
    const available = element.querySelector("[data-testid='token-stat-available']");
    expect(available?.textContent).toContain("Total available tokens");
    expect(available?.textContent).toContain("135.41M");
    expect(available?.textContent).toContain("0 used of 135.41M free tokens / month");
    expect(available?.textContent).toContain("Unlimited access: 4 providers");
    expect(available?.querySelector("[role='progressbar']")).not.toBeNull();
  });

  it("keeps the documented allowance for keyless connected providers and counts unlimited access", async () => {
    vi.stubGlobal(
      "fetch",
      routedFetch({
        "/api/free-tier/summary": async () =>
          jsonResponse(
            freeTierSummary({
              usedThisMonth: 0,
              remaining: 135_411_000,
              connectedProviders: ["duckduckgo-web", "cloudflare-playground"],
              connectedRealTokens: 0,
              connectedRemaining: 0,
              connectedUnlimitedProviders: ["cloudflare-playground"],
            })
          ),
      })
    );

    const element = await render();
    const available = element.querySelector("[data-testid='token-stat-available']");
    expect(available?.textContent).toContain("Total available tokens");
    expect(available?.textContent).toContain("135.41M");
    expect(available?.textContent).toContain("0 used of 135.41M free tokens / month");
    expect(available?.textContent).toContain("Unlimited access: 3 providers");
    expect(available?.textContent).toContain("1 connected");
    expect(available?.querySelector("[role='progressbar']")).not.toBeNull();
  });

  it("falls back to the documented monthly allowance when remaining is withheld", async () => {
    vi.stubGlobal(
      "fetch",
      routedFetch({
        "/api/free-tier/summary": async () =>
          jsonResponse(
            freeTierSummary({
              remaining: null,
              usedThisMonth: null,
              realTokens: 90_000_000,
              connectedProviders: null,
              connectedRealTokens: null,
              connectedRemaining: null,
            })
          ),
      })
    );

    const element = await render();
    const available = element.querySelector("[data-testid='token-stat-available']");
    expect(available?.textContent).toContain("Total available tokens");
    expect(available?.textContent).toContain("90M");
    expect(available?.textContent).toContain("Documented free tokens available per month");
  });

  it("keeps placeholders and exposes an error retry when the requests fail", async () => {
    let offline = true;
    const fetchMock = vi.fn(async (url: string) => {
      if (offline) throw new Error("offline");
      if (url === "/api/system/token-stats") return jsonResponse(tokenStats());
      if (url === "/api/free-tier/summary") return jsonResponse(freeTierSummary());
      throw new Error(`unexpected request: ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    const element = await render();
    expect(element.textContent).toContain("--");
    expect(element.textContent).toContain("Unable to load token statistics.");
    expect(element.textContent).toContain("Unable to load available tokens.");

    offline = false;
    const retry = element.querySelector<HTMLButtonElement>("[data-testid='token-stats-retry']");
    expect(retry).not.toBeNull();
    await act(async () => {
      retry?.click();
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(fetchMock).toHaveBeenCalledTimes(4);
    expect(element.textContent).toContain("1.25M");
    expect(element.textContent).toContain("134.07M");
  });
});
