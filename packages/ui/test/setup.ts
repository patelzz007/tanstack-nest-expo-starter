import * as matchers from "@testing-library/jest-dom/matchers";
import { cleanup } from "@testing-library/react";

// The runner's globals, never an import from "vitest": the root run and this package can resolve different copies of it,
// and loading the second one breaks `rejects.toThrow`.
expect.extend(matchers);

afterEach(() => cleanup());

// jsdom implements none of these layout and observer APIs, which the components call.
class ObserverStub {
  public observe(): void {}
  public unobserve(): void {}
  public disconnect(): void {}
  public takeRecords(): object[] {
    return [];
  }
}

// Answers width queries from the window's width, as a browser does; every other query is unmatched.
function matchesViewport(query: string): boolean {
  const bounds = /^\((?<edge>min|max)-width: (?<pixels>\d+)px\)$/.exec(query)?.groups;
  if (bounds === undefined) return false;
  const pixels = Number(bounds["pixels"]);
  return bounds["edge"] === "min" ? window.innerWidth >= pixels : window.innerWidth <= pixels;
}

function stubBrowser(): void {
  vi.stubGlobal("ResizeObserver", ObserverStub);
  vi.stubGlobal("IntersectionObserver", ObserverStub);
  // Defined, not stubbed: a test's `vi.unstubAllGlobals()` must leave it in place.
  window.matchMedia = (query: string): MediaQueryList => ({
    matches: matchesViewport(query),
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  });
  Element.prototype.scrollIntoView = () => {};
  Element.prototype.scrollTo = () => {};
  Element.prototype.getAnimations = () => [];
}

// Server-rendering tests run in the node environment, which has no DOM to complete.
if (globalThis.window !== undefined) stubBrowser();
