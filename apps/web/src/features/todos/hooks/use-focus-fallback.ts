import { restoreStrandedFocus } from "@repo/ui/lib/core/restore-stranded-focus";
import { type RefObject, useEffect } from "react";

/**
 * Gives the focus to `fallback` when what had it inside `area` is taken away, as a row is that no longer matches the
 * filter once the API has the change. The browser would leave the focus on the page itself, where a keyboard or screen
 * reader user has lost their place. Focus that moved on by itself stays where it went.
 */
export function useFocusFallback(area: RefObject<HTMLElement | null>, fallback: RefObject<HTMLElement | null>): void {
  useEffect((): (() => void) | undefined => {
    const root = area.current;
    if (root === null) return undefined;
    let focused: Element | null = null;
    /** Remembers what has the focus inside the area. */
    const remember = (): void => {
      focused = root.ownerDocument.activeElement;
    };
    const observer = new MutationObserver((): void => {
      if (focused === null || focused.isConnected) return;
      focused = null;
      restoreStrandedFocus(fallback.current);
    });
    root.addEventListener("focusin", remember);
    observer.observe(root, { childList: true, subtree: true });
    return (): void => {
      root.removeEventListener("focusin", remember);
      observer.disconnect();
    };
  }, [area, fallback]);
}
