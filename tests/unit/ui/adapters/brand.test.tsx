// @vitest-environment jsdom
import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

const { default: OmniRouteLogo, OmniRouteLockup } =
  await import("@/shared/components/OmniRouteLogo");

afterEach(() => cleanup());

describe("brand wrappers → kit ProductIcon / ProductLockup", () => {
  it("OmniRouteLogo keeps the size/className API and renders the supplied KernelRouter logo", () => {
    const { container } = render(<OmniRouteLogo size={22} className="x" />);
    const img = container.querySelector('img[data-brand="kernelrouter"]') as HTMLImageElement;
    expect(img).not.toBeNull();
    expect(img.getAttribute("src")).toBe("/brand/kernelrouter-logo.png");
    expect(img.classList.contains("ci-keak-product-icon")).toBe(true);
    expect(img.classList.contains("x")).toBe(true);
    expect(img.getAttribute("width")).toBe("22");
    // The kit rule `.ci-keak-product-icon { width: 2em; height: 2em }` (@layer components) beats
    // width/height attributes in a browser, so the size must also travel as inline style.
    expect(img.style.width).toBe("22px");
    expect(img.style.height).toBe("22px");
    expect(img.getAttribute("aria-hidden")).toBe("true");
    expect(container.querySelector("svg")).toBeNull();
  });

  it("OmniRouteLockup renders the KernelRouter by Y#U lockup with one accessible name", () => {
    render(<OmniRouteLockup />);
    expect(screen.getByRole("img", { name: "KernelRouter by Y#U" })).not.toBeNull();
  });

  it("OmniRouteLockup honours white-label name/logo", () => {
    render(<OmniRouteLockup name="Acme Router" logoSrc="data:image/png;base64,AAAA" />);
    expect(screen.getByRole("img", { name: "Acme Router" })).not.toBeNull();
    expect(screen.getByText("Acme Router")).not.toBeNull();
  });

  it("OmniRouteLockup never yields an empty accessible name for an empty white-label name", () => {
    render(<OmniRouteLockup name="" logoSrc="data:image/png;base64,AAAA" />);
    expect(screen.getByRole("img", { name: "KernelRouter" })).not.toBeNull();
  });
});
