"use client";

import * as React from "react";

/**
 * Restores a control's value when the form of its hidden field resets. Listens on the field's own root (the document,
 * or a shadow root) and asks for its form at reset time, so a `form` attribute or an owner that changes later is
 * honoured; the restore waits a task, like a native reset's default action, because any listener may still cancel it.
 *
 * **How to use:** keep the hidden field's element in state (a callback ref) and pass it here; `null` while the control
 * renders no field.
 */
export function useFormReset(field: HTMLInputElement | null, reset: () => void): void {
  const restore = React.useEffectEvent(reset);
  React.useEffect((): (() => void) | undefined => {
    if (field === null) {
      return undefined;
    }
    const root = field.getRootNode();
    let pending = 0;
    const onReset = (event: Event): void => {
      if (event.target !== field.form) {
        return;
      }
      pending = window.setTimeout((): void => {
        if (!event.defaultPrevented) {
          restore();
        }
      });
    };
    root.addEventListener("reset", onReset, true);
    return (): void => {
      root.removeEventListener("reset", onReset, true);
      window.clearTimeout(pending);
    };
  }, [field]);
}
