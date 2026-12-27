import { LazyMotionProvider, loadDomAnimation } from "@repo/ui/components/lazy-motion";
import { render, screen } from "@testing-library/react";
import { domAnimation, m } from "motion/react";

describe("LazyMotionProvider", () => {
  it("fetches motion/react's DOM animation features on demand", async () => {
    await expect(loadDomAnimation()).resolves.toBe(domAnimation);
  });

  it("renders its m.* children", () => {
    render(
      <LazyMotionProvider>
        <m.div data-testid="animated" initial={false} animate={{ opacity: 1 }} />
      </LazyMotionProvider>,
    );
    expect(screen.getByTestId("animated")).toBeDefined();
  });
});
