import { useTriggeredEffect } from "@repo/ui/hooks/use-triggered-effect";
import type { RefObject } from "react";

/**
 * Keeps a scrolling row of step buttons showing the one that matters. Past the collapsed width (many steps in a small
 * box) the row scrolls, so the current step comes back into view when it changes or the row resizes, and a step comes
 * into view when focus lands on it (the browser leaves a half-hidden one where it is). Only the row scrolls, never
 * the page. `current` is the step shown: the row is re-measured whenever it changes.
 */
export function useRevealTab(rowRef: RefObject<HTMLElement | null>, current: number): void {
  useTriggeredEffect(current, (): (() => void) | undefined => {
    const row = rowRef.current;
    if (row === null) return undefined;
    const reveal = (step: Element | null): void => {
      if (step === null) return;
      const box = row.getBoundingClientRect();
      const { left, right } = step.getBoundingClientRect();
      if (left < box.left || right > box.right) {
        row.scrollLeft += (left + right - box.left - box.right) / 2;
      }
    };
    const onFocus = (event: FocusEvent): void => {
      reveal(event.target instanceof Element ? event.target.closest('[data-slot="stepper-trigger"]') : null);
    };
    const observer = new ResizeObserver((): void => {
      reveal(row.querySelector('[aria-current="step"]'));
    });
    observer.observe(row);
    row.addEventListener("focusin", onFocus);
    return (): void => {
      observer.disconnect();
      row.removeEventListener("focusin", onFocus);
    };
  });
}
