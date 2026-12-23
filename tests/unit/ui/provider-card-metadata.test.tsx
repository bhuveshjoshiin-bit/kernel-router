// @vitest-environment jsdom
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import enMessages from "@/i18n/messages/en.json";

const providerMessages = enMessages.providers as Record<string, string>;

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string, values?: Record<string, unknown>) => {
    const message = providerMessages[key] ?? key;
    return message.replace(/\{(\w+)\}/g, (_, name) => String(values?.[name]));
  },
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => {} }) }));
vi.mock("@/shared/components/ProviderTestSlideOver", () => ({ default: () => null }));
vi.mock("@/shared/components/ProviderIcon", () => ({ default: () => <span /> }));
vi.mock("next/image", () => ({
  default: ({ src, alt }: { src: string; alt: string }) => (
    // eslint-disable-next-line @next/next/no-img-element -- deterministic next/image test double
    <img src={src} alt={alt} />
  ),
}));

const { default: ProviderCard } =
  await import("@/app/(dashboard)/dashboard/providers/components/ProviderCard");

let container: HTMLDivElement | null = null;
let root: Root | null = null;

beforeEach(() => {
  (
    globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;
});

afterEach(() => {
  if (root) {
    act(() => root.unmount());
    root = null;
  }
  container?.remove();
  container = null;
});

function renderCard(props: {
  hasFree?: boolean;
  authType?: string;
  stats?: Record<string, unknown>;
}) {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => {
    root!.render(
      <ProviderCard
        providerId="provider-a"
        provider={{ id: "provider-a", name: "Provider A", hasFree: props.hasFree }}
        stats={{ total: 1, connected: 1, error: 0, warning: 0, ...props.stats }}
        authType={props.authType ?? "apikey"}
        onToggle={() => {}}
      />
    );
  });
  return container;
}

describe("ProviderCard operator metadata", () => {
  it("shows auth type, free tier, model count and last successful use", () => {
    const rendered = renderCard({
      hasFree: true,
      authType: "oauth",
      stats: { modelCount: 12, lastSuccessRelative: "5m ago" },
    });
    const metadata = rendered.querySelector("[data-testid='provider-card-metadata']");
    expect(metadata?.textContent).toContain("OAuth");
    expect(metadata?.textContent).toContain("Free Tier");
    expect(rendered.querySelector("[data-testid='provider-model-count']")?.textContent).toBe(
      "12 models"
    );
    expect(rendered.querySelector("[data-testid='provider-last-success']")?.textContent).toBe(
      "Last success 5m ago"
    );
  });

  it("labels providers without a free tier explicitly and never fakes success", () => {
    const rendered = renderCard({
      hasFree: false,
      authType: "apikey",
      stats: { modelCount: 1, lastSuccessRelative: null },
    });
    const metadata = rendered.querySelector("[data-testid='provider-card-metadata']");
    expect(metadata?.textContent).toContain("No free tier");
    expect(rendered.querySelector("[data-testid='provider-model-count']")?.textContent).toBe(
      "1 model"
    );
    expect(rendered.querySelector("[data-testid='provider-last-success']")?.textContent).toBe(
      "No successful use yet"
    );
  });
});
