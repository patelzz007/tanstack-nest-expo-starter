// The toast's provider and hook, which screens import through index.ts. `useToast()` confirms an action's outcome:
// `success("Profile saved.")`, `error(message)`. Every command takes options (a title, an icon or avatar, actions, rich
// content, a look, how long it stays, top or bottom) and returns the toast's id; `update(id, …)` rewrites a toast in
// place (a loading toast that settles), and `promise(work, messages)` shows a loading toast that turns into a success or
// an error when the work settles. The root layout's ToastHost shows it.

import * as React from "react";

import {
  INITIAL_TOAST_STATE,
  toastReducer,
  type ToastMessage,
  type ToastOptions,
  type ToastState,
  type ToastTone,
} from "./toast-state";

/** A promise toast's words: while it runs, once it succeeded (from its result), and if it failed. */
export interface ToastPromiseMessages<TResult> {
  readonly loading: string;
  readonly success: (result: TResult) => string;
  readonly error: string;
}

export interface ToastCommands {
  readonly show: (tone: ToastTone, message: string, options?: ToastOptions) => number;
  readonly success: (message: string, options?: ToastOptions) => number;
  readonly error: (message: string, options?: ToastOptions) => number;
  readonly info: (message: string, options?: ToastOptions) => number;
  readonly warning: (message: string, options?: ToastOptions) => number;
  readonly loading: (message: string, options?: ToastOptions) => number;
  /** Rewrites the toast `id` in place, if it is still on show. */
  readonly update: (id: number, tone: ToastTone, message: string, options?: ToastOptions) => void;
  readonly promise: <TResult>(
    work: Promise<TResult>,
    messages: ToastPromiseMessages<TResult>,
    options?: ToastOptions,
  ) => Promise<TResult>;
  readonly dismissed: (id: number) => void;
  /** Closes the toast on show, if any: what an action on the toast calls once it is done. */
  readonly dismissCurrent: () => void;
}

interface ToastStore {
  readonly current: ToastMessage | null;
  readonly commands: ToastCommands;
}

const ToastContext = React.createContext<ToastStore | null>(null);

function useToastStore(): ToastStore {
  const store = React.useContext(ToastContext);
  if (store === null) {
    throw new Error("useToast and useCurrentToast need a ToastProvider above them.");
  }
  return store;
}

export function ToastProvider({ children }: { readonly children: React.ReactNode }): React.JSX.Element {
  // The state also lives in a ref, so that `show` can answer the new toast's id before React renders again.
  const latest = React.useRef<ToastState>(INITIAL_TOAST_STATE);
  const [state, setState] = React.useState<ToastState>(INITIAL_TOAST_STATE);
  const commands = React.useMemo((): ToastCommands => {
    const dispatch = (action: Parameters<typeof toastReducer>[1]): void => {
      latest.current = toastReducer(latest.current, action);
      setState(latest.current);
    };
    const show = (tone: ToastTone, message: string, options?: ToastOptions): number => {
      const id = latest.current.nextId;
      dispatch({ type: "shown", tone, message, options });
      return id;
    };
    const update = (id: number, tone: ToastTone, message: string, options?: ToastOptions): void => {
      dispatch({ type: "updated", id, tone, message, options });
    };
    const dismissed = (id: number): void => {
      dispatch({ type: "dismissed", id });
    };
    return {
      show,
      success: (message: string, options?: ToastOptions): number => show("success", message, options),
      error: (message: string, options?: ToastOptions): number => show("error", message, options),
      info: (message: string, options?: ToastOptions): number => show("info", message, options),
      warning: (message: string, options?: ToastOptions): number => show("warning", message, options),
      loading: (message: string, options?: ToastOptions): number => show("loading", message, { durationMs: null, ...options }),
      update,
      promise: <TResult,>(
        work: Promise<TResult>,
        messages: ToastPromiseMessages<TResult>,
        options?: ToastOptions,
      ): Promise<TResult> => {
        const id = show("loading", messages.loading, { ...options, durationMs: null });
        // The toast follows the work; the caller still gets the work's own outcome.
        work.then(
          (result: TResult): void => {
            update(id, "success", messages.success(result), options);
          },
          (): void => {
            update(id, "error", messages.error, options);
          },
        );
        return work;
      },
      dismissed,
      dismissCurrent: (): void => {
        const { current } = latest.current;
        if (current !== null) {
          dismissed(current.id);
        }
      },
    };
  }, []);
  const store: ToastStore = { current: state.current, commands };
  return <ToastContext.Provider value={store}>{children}</ToastContext.Provider>;
}

export function useCurrentToast(): ToastMessage | null {
  return useToastStore().current;
}

export function useToast(): ToastCommands {
  return useToastStore().commands;
}
