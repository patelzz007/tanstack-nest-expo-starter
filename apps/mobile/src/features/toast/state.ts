// The toast: one short message confirming what an action did (saved, turned on, failed). One toast at a time: a newer
// one replaces the one on show. Not persisted.

import type { LucideIcon } from "@repo/ui-native/components/icon";
import type { ToastLook } from "@repo/ui-native/components/toast";
import type * as React from "react";

export type ToastTone = "default" | "loading" | "success" | "info" | "warning" | "error";

/** Where a toast shows: at the top (default) or the bottom of the screen. */
export type ToastPosition = "top" | "bottom";

/** What a toast may carry beyond its tone and message. */
export interface ToastOptions {
  readonly title?: string | undefined;
  readonly icon?: LucideIcon | undefined;
  readonly leading?: React.ReactNode | undefined;
  readonly content?: React.ReactNode | undefined;
  readonly actions?: React.ReactNode | undefined;
  readonly look?: ToastLook | undefined;
  readonly closeButton?: boolean | undefined;
  /** How long it stays, in ms; `null` until closed. Default by tone. */
  readonly durationMs?: number | null | undefined;
  readonly position?: ToastPosition | undefined;
}

export interface ToastMessage {
  /** Tells this toast from the one it replaced: a timer only ever dismisses its own toast. */
  readonly id: number;
  readonly tone: ToastTone;
  readonly message: string;
  readonly options?: ToastOptions | undefined;
}

export interface ToastState {
  readonly current: ToastMessage | null;
  readonly nextId: number;
}

export const INITIAL_TOAST_STATE: ToastState = { current: null, nextId: 1 };

export type ToastAction =
  | { readonly type: "shown"; readonly tone: ToastTone; readonly message: string; readonly options?: ToastOptions | undefined }
  | {
      readonly type: "updated";
      readonly id: number;
      readonly tone: ToastTone;
      readonly message: string;
      readonly options?: ToastOptions | undefined;
    }
  | { readonly type: "dismissed"; readonly id: number };

export function toastReducer(state: ToastState, action: ToastAction): ToastState {
  switch (action.type) {
    case "shown":
      return {
        current: { id: state.nextId, tone: action.tone, message: action.message, options: action.options },
        nextId: state.nextId + 1,
      };
    case "updated":
      // A toast is rewritten in place (a loading toast that settles) and stays where it sits; one already gone stays gone.
      return state.current?.id === action.id
        ? {
            ...state,
            current: {
              id: action.id,
              tone: action.tone,
              message: action.message,
              options: { ...action.options, position: action.options?.position ?? state.current.options?.position },
            },
          }
        : state;
    case "dismissed":
      // A late dismissal of a toast that was already replaced leaves the newer one on show.
      return state.current?.id === action.id ? { ...state, current: null } : state;
  }
}
