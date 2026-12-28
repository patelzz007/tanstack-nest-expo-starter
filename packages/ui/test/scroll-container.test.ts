import { findPageScrollContainer } from "@repo/ui/lib/core/scroll-container";

afterEach((): void => {
  document.body.replaceChildren();
});

describe("findPageScrollContainer", () => {
  it.each(["auto", "scroll", "overlay"])("finds the nearest ancestor with overflow-y: %s", (overflow) => {
    const scroller = document.createElement("div");
    scroller.style.overflowY = overflow;
    const child = document.createElement("span");
    scroller.append(child);
    document.body.append(scroller);

    expect(findPageScrollContainer(child)).toBe(scroller);
  });

  it("falls back to the window", () => {
    const child = document.createElement("span");
    document.body.append(child);

    expect(findPageScrollContainer(child)).toBe(window);
    expect(findPageScrollContainer(null)).toBe(window);
  });
});
