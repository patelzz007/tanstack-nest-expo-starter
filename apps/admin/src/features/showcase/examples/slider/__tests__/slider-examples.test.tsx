// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { featureExamplesOf, type ShowcaseFeatureExample } from "../../../../../../test/showcase/feature-examples";
import { UiKitTestProviders } from "../../../../../../test/showcase/providers";

const SLIDER_EXAMPLES = await featureExamplesOf("slider");

// ── jsdom fidelity shims ────────────────────────────────────────────────────
// jsdom has no layout engine; base-ui's slider observes its track's size. With
// nothing measured, base-ui keeps each thumb `visibility: hidden`, so the range
// inputs are queried with `hidden: true`.

const INCLUDE_UNMEASURED = { hidden: true };

class NoopResizeObserver {
  public observe(): void {
    return;
  }
  public unobserve(): void {
    return;
  }
  public disconnect(): void {
    return;
  }
}

beforeEach((): void => {
  vi.stubGlobal("ResizeObserver", NoopResizeObserver);
});

afterEach((): void => {
  cleanup();
  vi.unstubAllGlobals();
});

function exampleById(id: string): ShowcaseFeatureExample {
  const example = SLIDER_EXAMPLES.find((candidate) => candidate.id === id);
  if (example === undefined) throw new Error(`Missing example ${id}`);
  return example;
}

describe("Slider gallery examples", () => {
  it.each(SLIDER_EXAMPLES.map((example): [string, ShowcaseFeatureExample] => [example.label, example]))(
    "renders %s",
    (_label: string, { component: Component }: ShowcaseFeatureExample): void => {
      render(<Component />, { wrapper: UiKitTestProviders });

      expect(screen.getAllByRole("slider", INCLUDE_UNMEASURED).length).toBeGreaterThan(0);
    },
  );

  it("keeps the number field and the slider in sync", (): void => {
    const { component: Component } = exampleById("c-slider-7");
    render(<Component />, { wrapper: UiKitTestProviders });

    const slider = screen.getByRole("slider", INCLUDE_UNMEASURED);
    expect(slider).toHaveProperty("value", "50");

    fireEvent.keyDown(slider, { key: "ArrowRight" });

    expect(slider).toHaveProperty("value", "51");
    expect(screen.getByRole("spinbutton", { name: "Opacity" })).toHaveProperty("value", "51");
  });
});
