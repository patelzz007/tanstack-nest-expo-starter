"use client";

// The text direction an element sits in, as the nearest `dir` attribute says (spec §5.12, §11.6 right to left). The
// DataTable's column window and the Spreadsheet's keys and sheet tabs read it, so both follow the page they are on.

import * as React from "react";

/** Whether `element`'s text runs right to left. */
function isRtlOf(element: HTMLElement | null): boolean {
  return element?.closest("[dir]")?.getAttribute("dir") === "rtl";
}

/** Tells `listener` of every change to a `dir` attribute in the document. */
function subscribeToDirection(listener: () => void): () => void {
  const observer = new MutationObserver(listener);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["dir"], subtree: true });
  return (): void => observer.disconnect();
}

/** A server render has no element: it reads left to right, as the first client render does. */
function serverIsRtl(): boolean {
  return false;
}

/**
 * Whether the element in `ref` sits in right-to-left text. The element is not mounted on the first render; as an
 * external store, the direction is checked again once it is, and the component renders again if it differs, even when
 * nothing else renders it. It also follows a page that changes `dir`.
 */
export function useIsRtl(ref: React.RefObject<HTMLElement | null>): boolean {
  return React.useSyncExternalStore(subscribeToDirection, (): boolean => isRtlOf(ref.current), serverIsRtl);
}
