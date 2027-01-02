// jsdom has no ResizeObserver, and the DataTable measures its header with one. This one reports every observed element
// once, at the size of a desktop window, as a browser does when it starts observing; sizes never change after. Files
// whose other tests draw a chart install it only around the tests that show the table: the chart draws at its first
// size without one.
import { beforeEach, vi } from "vite-plus/test";

/** The size every observed element has. */
const WINDOW = { width: 1024, height: 768 };

/** Reports each observed element once, at the size of a window. */
class WindowResizeObserver {
  public constructor(private readonly callback: ResizeObserverCallback) {}

  /** Reports the element at once, as a browser does. */
  public observe(target: Element): void {
    const contentRect = new DOMRectReadOnly(0, 0, WINDOW.width, WINDOW.height);
    const sizes = { borderBoxSize: [], contentBoxSize: [], devicePixelContentBoxSize: [] };
    this.callback([{ target, contentRect, ...sizes }], this);
  }

  /** Sizes never change, so there is nothing to stop. */
  public unobserve(): void {}

  /** Sizes never change, so there is nothing to stop. */
  public disconnect(): void {}
}

/** Gives every test of the file, or of the `describe` it is called in, a ResizeObserver. Unstub it after each test. */
export function stubResizeObserver(): void {
  beforeEach((): void => {
    vi.stubGlobal("ResizeObserver", WindowResizeObserver);
  });
}
