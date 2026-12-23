// @vitest-environment jsdom
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import enMessages from "@/i18n/messages/en.json";

const providerMessages = enMessages.providers as Record<string, string>;

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string, values?: Record<string, unknown>) => {
    const message = providerMessages[key];
    if (message === undefined) throw new Error(`missing providers message: ${key}`);
    return message.replace(/\{(\w+)\}/g, (_, name) => String(values?.[name]));
  },
}));

import ModelSyncStatusCard from "@/app/(dashboard)/dashboard/providers/components/ModelSyncStatusCard";

function payload(status: Record<string, unknown> | null = null) {
  return {
    initialized: true,
    modelSyncInitialized: true,
    modelSync: status ?? {
      running: true,
      cycleRunning: false,
      configuredIntervalMs: 21_600_000,
      intervalMs: 21_600_000,
      startupDelayMs: 90_000,
      staggerOffsetMs: 2_700_000,
      lastSyncAt: "2026-12-22T10:00:00.000Z",
      lastCycle: {
        status: "completed",
        startedAt: "2026-12-22T09:59:50.000Z",
        completedAt: "2026-12-22T10:00:00.000Z",
        connections: 3,
        succeeded: 2,
        failed: 1,
      },
    },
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
    root.render(<ModelSyncStatusCard />);
  });
  containers.push({ root, element });
  await flush();
  return element;
}

describe("ModelSyncStatusCard", () => {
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

  it("reports running scheduler, interval, last sync and last cycle outcome", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(payload()));
    vi.stubGlobal("fetch", fetchMock);

    const element = await render();

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/sync/initialize",
      expect.objectContaining({ cache: "no-store" })
    );
    expect(element.querySelector("[data-testid='model-sync-status-state']")?.textContent).toContain(
      "Scheduled"
    );
    expect(
      element.querySelector("[data-testid='model-sync-status-interval']")?.textContent
    ).toContain("Every 6h");
    expect(
      element.querySelector("[data-testid='model-sync-status-last-sync']")?.textContent
    ).toContain("Last sync:");
    expect(
      element.querySelector("[data-testid='model-sync-status-last-cycle']")?.textContent
    ).toContain("2/3 connections synced");
  });

  it("shows disabled state and no sync yet", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        jsonResponse(
          payload({
            running: false,
            cycleRunning: false,
            configuredIntervalMs: null,
            intervalMs: null,
            startupDelayMs: 90_000,
            staggerOffsetMs: 2_700_000,
            lastSyncAt: null,
            lastCycle: null,
          })
        )
      )
    );

    const element = await render();
    expect(element.querySelector("[data-testid='model-sync-status-state']")?.textContent).toContain(
      "Disabled"
    );
    expect(element.textContent).toContain("No completed sync yet");
    expect(element.querySelector("[data-testid='model-sync-status-interval']")).toBeNull();
  });

  it("shows a retry action when the status request fails", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ error: "no" }, 500))
      .mockResolvedValueOnce(jsonResponse(payload()));
    vi.stubGlobal("fetch", fetchMock);

    const element = await render();
    expect(element.textContent).toContain("Unable to read model sync status.");
    const retry = element.querySelector<HTMLButtonElement>(
      "[data-testid='model-sync-status-retry']"
    );
    await act(async () => {
      retry?.click();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(element.textContent).toContain("Scheduled");
  });
});
