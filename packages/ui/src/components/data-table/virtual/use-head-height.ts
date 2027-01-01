"use client";

// The sticky header's height as a CSS variable on the viewport (`--data-table-head-height`), so rows pinned to the top
// stick right under it, whatever its density or number of header rows, with no gap and no overlap.

import * as React from "react";

/** Keeps `--data-table-head-height` on `viewport` equal to its header's height. */
export function useHeadHeight(viewport: React.RefObject<HTMLDivElement | null>): void {
  React.useLayoutEffect((): (() => void) | undefined => {
    const root = viewport.current;
    if (root === null) return undefined;
    const head = root.querySelector("thead");
    if (head === null) return undefined;
    /** Writes the header's current height. */
    const write = (): void => root.style.setProperty("--data-table-head-height", `${String(head.offsetHeight)}px`);
    write();
    // Where there is no ResizeObserver (a test's DOM, an old browser), the height is written once.
    if (globalThis.ResizeObserver === undefined) return undefined;
    const observer = new ResizeObserver(write);
    observer.observe(head);
    return (): void => observer.disconnect();
  }, [viewport]);
}
