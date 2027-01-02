// The features' lifecycle (ADR-0032). A feature may set something up when the grid mounts (a listener, an observer)
// and return its cleanup. Setup runs in list order after mount, cleanup in reverse order on unmount. Both are
// idempotent, so React's strict mode (mount, unmount, mount) leaves exactly one setup live. A setup or cleanup that
// throws warns and the others go on (ADR-0039).

import type { GridWarnings } from "../ports/grid-ports";
import { gridWarning } from "../types/grid-warning";

/** What the lifecycle needs of a feature: its id and an optional setup that returns its cleanup. */
export interface GridLifecycleFeature {
  readonly id: string;
  readonly setup?: () => (() => void) | undefined;
}

/** Mounts and unmounts a grid's features. */
export interface GridLifecycle {
  mount(): void;
  unmount(): void;
  mounted(): boolean;
}

/** A lifecycle over `features`, warning through `warnings`. */
export function createGridLifecycle(features: readonly GridLifecycleFeature[], warnings: GridWarnings): GridLifecycle {
  let cleanups: { readonly id: string; readonly run: () => void }[] = [];
  let isMounted = false;

  /** Runs `step`, and warns if it throws. */
  const guarded = (id: string, verb: string, step: () => void): void => {
    try {
      step();
    } catch (thrown) {
      warnings.warn(
        gridWarning(
          "feature-setup-failed",
          id,
          `The "${id}" feature failed to ${verb}: ${thrown instanceof Error ? thrown.message : String(thrown)}`,
        ),
      );
    }
  };

  return {
    mount: (): void => {
      if (isMounted) return;
      isMounted = true;
      for (const feature of features) {
        guarded(feature.id, "set up", (): void => {
          const cleanup = feature.setup?.();
          if (cleanup !== undefined) cleanups.push({ id: feature.id, run: cleanup });
        });
      }
    },
    unmount: (): void => {
      if (!isMounted) return;
      isMounted = false;
      // Last registered, first run. A reversed copy, since Hermes has no `toReversed`.
      const pending = [...cleanups];
      pending.reverse();
      cleanups = [];
      for (const cleanup of pending) guarded(cleanup.id, "clean up", cleanup.run);
    },
    mounted: (): boolean => isMounted,
  };
}
