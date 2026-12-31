import { useScrollPosition } from "@repo/ui/hooks/use-scroll-position";
import { act, fireEvent, renderHook } from "@testing-library/react";

const scrollWindow = (y: number) => {
  Object.defineProperty(window, "scrollY", { configurable: true, value: y });
  fireEvent.scroll(window);
};

afterEach(() => {
  Object.defineProperty(window, "scrollY", { configurable: true, value: 0 });
});

describe("useScrollPosition", () => {
  it("tracks the window when no element is given", () => {
    const { result } = renderHook(() => useScrollPosition());
    expect(result.current).toBe(0);

    act(() => scrollWindow(240));

    expect(result.current).toBe(240);
  });

  it("reads the position the page already has on mount", () => {
    Object.defineProperty(window, "scrollY", { configurable: true, value: 90 });

    const { result } = renderHook(() => useScrollPosition());

    expect(result.current).toBe(90);
  });

  it("tracks a scrollable element instead of the window", () => {
    const element = document.createElement("div");
    element.scrollTop = 15;
    const targetRef = { current: element };
    const { result } = renderHook(() => useScrollPosition({ targetRef }));
    expect(result.current).toBe(15);

    act(() => scrollWindow(500));
    expect(result.current).toBe(15);

    act(() => {
      element.scrollTop = 60;
      fireEvent.scroll(element);
    });
    expect(result.current).toBe(60);
  });

  it("removes its listener on unmount", () => {
    const element = document.createElement("div");
    const remove = vi.spyOn(element, "removeEventListener");
    const targetRef = { current: element };
    const { unmount } = renderHook(() => useScrollPosition({ targetRef }));

    unmount();

    expect(remove).toHaveBeenCalledWith("scroll", expect.any(Function));
  });
});
