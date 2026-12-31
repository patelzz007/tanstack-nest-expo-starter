import { isMobileViewport, useIsDesktop, useIsMobile } from "@repo/ui/hooks/use-mobile";
import { act, renderHook } from "@testing-library/react";
import { renderToString } from "react-dom/server";

const originalWidth = window.innerWidth;
const originalMatchMedia = window.matchMedia;

const stubMedia = () => {
  const target = new EventTarget();
  const media = vi.fn((query: string) => ({
    ...originalMatchMedia(query),
    addEventListener: target.addEventListener.bind(target),
    removeEventListener: target.removeEventListener.bind(target),
  }));
  window.matchMedia = media;
  return { media, change: () => target.dispatchEvent(new Event("change")) };
};

afterEach(() => {
  window.innerWidth = originalWidth;
  window.matchMedia = originalMatchMedia;
});

describe("useIsMobile", () => {
  it.each([
    [500, true],
    [1023, true],
    [1024, false],
    [1200, false],
  ])("at %ipx wide is %s", (width, expected) => {
    window.innerWidth = width;

    const { result } = renderHook(() => useIsMobile());

    expect(result.current).toBe(expected);
  });

  it("renders the wide layout on a server, which has no viewport", () => {
    window.innerWidth = 400;
    const Layout = () => <p>{useIsMobile() ? "narrow" : "wide"}</p>;

    expect(renderToString(<Layout />)).toBe("<p>wide</p>");
  });

  it("updates when the viewport crosses the breakpoint", () => {
    const { media, change } = stubMedia();
    window.innerWidth = 1200;
    const { result } = renderHook(() => useIsMobile());

    act(() => {
      window.innerWidth = 400;
      change();
    });

    expect(media).toHaveBeenCalledWith("(max-width: 1023px)");
    expect(result.current).toBe(true);
  });

  it("stops listening after unmount", () => {
    const { change } = stubMedia();
    window.innerWidth = 1024;
    let renders = 0;
    const { unmount } = renderHook(() => {
      renders += 1;
      return useIsMobile();
    });
    unmount();
    const before = renders;

    act(() => {
      window.innerWidth = 400;
      change();
    });

    expect(renders).toBe(before);
  });
});

describe("isMobileViewport", () => {
  it("reads the viewport at the moment of the call", () => {
    window.innerWidth = 500;
    expect(isMobileViewport()).toBe(true);
    window.innerWidth = 1200;
    expect(isMobileViewport()).toBe(false);
  });
});

describe("useIsDesktop", () => {
  it("is the other side of the breakpoint", () => {
    window.innerWidth = 1024;
    expect(renderHook(() => useIsDesktop()).result.current).toBe(true);
  });
});
