// @vitest-environment jsdom
import React from "react";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GradientText, Reveal, ShinyText, SpotlightCard } from "@/shared/components/reactbits";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("ReactBits-style local primitives", () => {
  it("renders reveal, shiny and gradient text with stable hooks", () => {
    const { getByTestId } = render(
      <Reveal data-testid="reveal" delayMs={120}>
        <ShinyText>KernelRouter</ShinyText>
        <GradientText>Token ledger</GradientText>
      </Reveal>
    );

    const reveal = getByTestId("reveal");
    expect(reveal.getAttribute("data-reactbits")).toBe("reveal");
    expect(reveal.className).toContain("kr-rb-reveal");
    expect(reveal.style.getPropertyValue("--kr-rb-delay")).toBe("120ms");
    expect(reveal.querySelector('[data-reactbits="shiny-text"]')).not.toBeNull();
    expect(reveal.querySelector('[data-reactbits="gradient-text"]')).not.toBeNull();
  });

  it("updates spotlight CSS variables on pointer move without re-rendering", () => {
    vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
      callback(0);
      return 1;
    });
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({
      x: 0,
      y: 0,
      top: 0,
      left: 0,
      bottom: 100,
      right: 100,
      width: 100,
      height: 100,
      toJSON: () => ({}),
    });

    const { container } = render(
      <SpotlightCard as="article" data-testid="spotlight">
        body
      </SpotlightCard>
    );
    const card = container.querySelector<HTMLElement>("[data-reactbits='spotlight-card']")!;
    expect(card.tagName).toBe("ARTICLE");
    expect(card.className).toContain("kr-rb-spotlight");

    fireEvent.pointerMove(card, { clientX: 24, clientY: 36, pointerType: "mouse" });
    expect(card.style.getPropertyValue("--kr-rb-x")).toBe("24px");
    expect(card.style.getPropertyValue("--kr-rb-y")).toBe("36px");

    fireEvent.pointerLeave(card);
    expect(card.style.getPropertyValue("--kr-rb-x")).toBe("");
  });
});
