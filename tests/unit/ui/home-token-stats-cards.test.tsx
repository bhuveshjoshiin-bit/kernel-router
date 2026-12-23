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

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status });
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

  it("renders six token cards with confirmed and estimated totals separated", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(tokenStats()));
    vi.stubGlobal("fetch", fetchMock);

    const element = await render();

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/system/token-stats",
      expect.objectContaining({ cache: "no-store" })
    );
    expect(element.querySelectorAll("[data-testid^='token-stat-']")).toHaveLength(6);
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

  it("keeps placeholders and exposes an error retry when the request fails", async () => {
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce(jsonResponse(tokenStats()));
    vi.stubGlobal("fetch", fetchMock);

    const element = await render();
    expect(element.textContent).toContain("--");
    expect(element.textContent).toContain("Unable to load token statistics.");

    const retry = element.querySelector<HTMLButtonElement>("[data-testid='token-stats-retry']");
    expect(retry).not.toBeNull();
    await act(async () => {
      retry?.click();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(element.textContent).toContain("1.25M");
  });
});
