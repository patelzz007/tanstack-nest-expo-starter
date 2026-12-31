// @vitest-environment jsdom
// Reading a ref the caller knows is attached: the element when it is, a named error when the invariant broke.
import { mountedElement } from "@repo/ui/lib/core/mounted-element";

describe("mountedElement", () => {
  it("returns the attached element, and throws by name for an empty ref", (): void => {
    const element = document.createElement("div");

    expect(mountedElement({ current: element }, "The viewport")).toBe(element);
    expect((): void => {
      mountedElement({ current: null }, "The viewport");
    }).toThrow("The viewport is not mounted");
  });
});
