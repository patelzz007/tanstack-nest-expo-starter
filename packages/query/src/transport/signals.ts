/** One signal that follows several, and the way to stop following them. */
export interface LinkedSignal {
  readonly signal: AbortSignal;
  /** Aborts this signal alone. */
  readonly abort: () => void;
  /** Must be called when the work ends: some sources live as long as the app and would keep every listener. */
  readonly release: () => void;
}

/** Follows several signals. `AbortSignal.any` does this, but Hermes does not have it. */
export function linkSignals(sources: readonly AbortSignal[]): LinkedSignal {
  const controller = new AbortController();
  const abort = (): void => controller.abort();

  for (const source of sources) {
    if (source.aborted) abort();
    source.addEventListener("abort", abort);
  }

  return {
    signal: controller.signal,
    abort,
    release: (): void => {
      for (const source of sources) source.removeEventListener("abort", abort);
    },
  };
}
