// The phone's adapter for the data grid's `GridTimeZoneSource` port (ADR-0038, Phase 0 answer 2): instants are epoch
// milliseconds, written on the wall clock of the viewer's own zone. A phone knows its zone from the start, so there is
// no server render to agree with; it can change while the app is away (its owner lands in another country), so the zone
// is read again each time the app comes back to the foreground, and a grid that subscribed is told when it moved.
import { createRuntimeGridTimeZoneSource, type GridTimeZoneSource, type RuntimeGridTimeZoneSource } from "@repo/ui-kit-logic";
import * as React from "react";
import { AppState, type AppStateStatus } from "react-native";

/**
 * A zone source over `runtime` (by default the runtime's own zone, from `Intl`, which Hermes reads from the phone's
 * settings) that tells its listeners when the zone has moved. The runtime keeps its formatter between reads, so the
 * zone is read afresh (`refresh`) only when the app becomes active.
 */
export function createNativeGridTimeZoneSource(
  runtime: RuntimeGridTimeZoneSource = createRuntimeGridTimeZoneSource(),
): GridTimeZoneSource {
  return {
    current: (): string => runtime.current(),
    subscribe: (listener: (timeZone: string) => void): (() => void) => {
      let last = runtime.current();
      const subscription = AppState.addEventListener("change", (status: AppStateStatus): void => {
        if (status !== "active") return;
        const next = runtime.refresh();
        if (next !== last) {
          last = next;
          listener(next);
        }
      });
      return (): void => subscription.remove();
    },
  };
}

/** The phone's zone source: one for the app, so every grid shares one AppState listener per subscriber. */
export const nativeGridTimeZoneSource: GridTimeZoneSource = createNativeGridTimeZoneSource();

/**
 * The viewer's IANA zone from `source`, rendered again when it moves. Pass it to the shared formatters' display region
 * (`resolveDisplayRegion({ locale, viewerTimeZone })`). Keep `source` stable: a module constant such as
 * {@link nativeGridTimeZoneSource}.
 */
export function useGridTimeZone(source: GridTimeZoneSource = nativeGridTimeZoneSource): string {
  return React.useSyncExternalStore(source.subscribe, source.current);
}
