// @vitest-environment jsdom
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import enMessages from "@/i18n/messages/en.json";

const analyticsMessages = enMessages.analytics as Record<string, string>;

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string, values?: Record<string, unknown>) => {
    const message = analyticsMessages[key];
    if (message === undefined) throw new Error(`missing analytics message: ${key}`);
    return message.replace(/\{(\w+)\}/g, (_, name) => String(values?.[name]));
  },
}));

import FreeFireBudgetTab from "@/app/(dashboard)/dashboard/analytics/FreeFireBudgetTab";

function ledgerPayload() {
  const windowTotals = { total: 1_000, confirmed: 800, estimated: 200, requests: 4 };
  return {
    generatedAt: "2026-12-22T12:00:00.000Z",
    basis: {
      confirmed: "Recorded usage rows",
      estimated: "Estimated usage rows",
      milestoneTarget: 10_000_000_000,
    },
    milestone: {
      target: 10_000_000_000,
      consumed: 1_000,
      remaining: 9_999_999_000,
      percent: 0.00001,
    },
    lifetime: {
      total: 1_000,
      confirmed: 800,
      estimated: 200,
      input: 700,
      output: 300,
      cacheRead: 100,
      cacheCreation: 50,
      reasoning: 25,
      requests: 4,
    },
    today: windowTotals,
    last7Days: windowTotals,
    last30Days: windowTotals,
    daily: [{ date: "2026-12-22", ...windowTotals }],
    providers: [{ provider: "provider-a", ...windowTotals }],
    models: [{ provider: "provider-a", model: "model-a", ...windowTotals }],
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
    root.render(<FreeFireBudgetTab />);
  });
  containers.push({ root, element });
  await flush();
  return element;
}

describe("FreeFireBudgetTab", () => {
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

  it("renders persistent ledger totals, milestone honesty note and confirmed/estimated split", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(ledgerPayload()));
    vi.stubGlobal("fetch", fetchMock);

    const element = await render();

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/system/token-stats",
      expect.objectContaining({ cache: "no-store" })
    );
    const text = element.textContent ?? "";
    expect(text).toContain("Free Fire Budget");
    expect(text).toContain("10B token milestone");
    expect(text).toContain("1K of 10B tokens recorded");
    expect(text).toContain("does not guarantee availability, capacity, or free access");
    expect(
      element.querySelector("[data-testid='free-fire-budget-confirmed']")?.textContent
    ).toContain("800");
    expect(
      element.querySelector("[data-testid='free-fire-budget-estimated']")?.textContent
    ).toContain("200");
    expect(
      element.querySelector("[data-testid='free-fire-budget-providers']")?.textContent
    ).toContain("provider-a");
    expect(element.querySelector("[data-testid='free-fire-budget-models']")?.textContent).toContain(
      "model-a"
    );
    expect(element.querySelector("[data-testid='free-fire-budget-input']")?.textContent).toContain(
      "700"
    );
    expect(
      element.querySelector("[data-testid='free-fire-budget-milestone'] [role='progressbar']")
    ).not.toBeNull();

    const refresh = element.querySelector<HTMLButtonElement>(
      "[data-testid='free-fire-budget-refresh']"
    );
    await act(async () => {
      refresh?.click();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("shows a retry action after a failed request", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ error: "no" }, 500))
      .mockResolvedValueOnce(jsonResponse(ledgerPayload()));
    vi.stubGlobal("fetch", fetchMock);

    const element = await render();
    expect(element.textContent).toContain("Unable to load the token ledger.");

    const retry = element.querySelector<HTMLButtonElement>(
      "[data-testid='free-fire-budget-retry']"
    );
    await act(async () => {
      retry?.click();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(element.textContent).toContain("10B token milestone");
  });
});
