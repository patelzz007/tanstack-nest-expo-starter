// jsdom stand-ins for what the gantt and event calendar examples touch and jsdom lacks.

import { vi } from "vite-plus/test";

/** A ResizeObserver that observes nothing: jsdom lays nothing out, so there is never a size to report. */
export class ResizeObserverStub {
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

/** A DOMRect-shaped box for stubbing layout jsdom does not compute. */
export function testRect(left: number, top: number, width: number, height: number): DOMRect {
  return new DOMRect(left, top, width, height);
}

/** Stubs what a gantt measures and captures; undo with `vi.unstubAllGlobals()`. */
export function stubGanttBrowserApis(): void {
  vi.stubGlobal("ResizeObserver", ResizeObserverStub);
  HTMLElement.prototype.setPointerCapture = vi.fn();
  HTMLElement.prototype.releasePointerCapture = vi.fn();
  HTMLElement.prototype.hasPointerCapture = vi.fn((): boolean => false);
  // The panes are Base UI scroll areas: after a scroll they wait on the viewport's animations, which jsdom lacks.
  Object.defineProperty(Element.prototype, "getAnimations", { configurable: true, value: (): Animation[] => [] });
}
