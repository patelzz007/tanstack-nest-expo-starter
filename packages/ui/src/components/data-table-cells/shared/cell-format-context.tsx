"use client";

// ============================================
// data-table-cells/shared/cell-format-context.tsx — locale, viewer's time zone, density and clock for the renderers
// ============================================
// The consumer names the locale (answer 27) and may name a time zone (a user's setting, or a cookie the app wrote).
// Otherwise the cells show instants in the viewer's own zone (Phase 0 answer 2), resolved hydration-safely: the
// server and the hydrating client both use the platform zone (`PLATFORM_DISPLAY_REGION`), so their text is identical;
// once hydrated, React re-renders with the browser's zone, read from the runtime adapter of Phase 1's
// `GridTimeZoneSource` port. This hook is how the web reads that port hydration-safely.

import {
  createRuntimeGridTimeZoneSource,
  PLATFORM_DISPLAY_REGION,
  resolveDisplayRegion,
  type GridTimeZoneSource,
  type ResolvedDisplayRegion,
} from "@repo/ui-kit-logic";
import * as React from "react";

import type { DataTableCellDensity } from "./cell-types";

/** What the renderers read from the nearest provider. */
export interface DataTableCellFormat {
  readonly region: ResolvedDisplayRegion;
  readonly density: DataTableCellDensity;
}

/** The props of {@link DataTableCellFormatProvider}. */
export interface DataTableCellFormatProviderProps {
  /** BCP 47 locale numbers and dates are written in, e.g. `en-MY`. */
  readonly locale: string;
  /** An IANA zone to show instants in; leave it out to use each viewer's own zone. */
  readonly timeZone?: string | undefined;
  /** The row density of the cells inside. Default `default`. */
  readonly density?: DataTableCellDensity | undefined;
  readonly children?: React.ReactNode;
}

const CellFormatContext = React.createContext<DataTableCellFormat | null>(null);

/** The browser's own zone: read only on the client, after hydration. */
const VIEWER_TIME_ZONE: GridTimeZoneSource = createRuntimeGridTimeZoneSource();

/** The browser's own zone, once rendering on the client. */
function readViewerTimeZone(): string {
  return VIEWER_TIME_ZONE.current();
}

/** A server render and the hydrating client cannot know the viewer's zone. */
function readServerTimeZone(): null {
  return null;
}

/**
 * The region instants are written in for `locale` and an optional consumer zone: the consumer's zone, else the
 * viewer's after hydration, else the platform's. Server and hydration renders agree, so there is no mismatch.
 */
export function useViewerDisplayRegion(locale: string, timeZone?: string): ResolvedDisplayRegion {
  const viewer = React.useSyncExternalStore<string | null>(VIEWER_TIME_ZONE.subscribe, readViewerTimeZone, readServerTimeZone);
  return React.useMemo(
    (): ResolvedDisplayRegion =>
      resolveDisplayRegion({
        locale,
        timeZone,
        viewerTimeZone: viewer,
      }),
    [locale, timeZone, viewer],
  );
}

/** Gives the cells inside a locale, a time zone and a density. */
export function DataTableCellFormatProvider({
  locale,
  timeZone,
  density = "default",
  children,
}: DataTableCellFormatProviderProps): React.JSX.Element {
  const region = useViewerDisplayRegion(locale, timeZone);
  const value = React.useMemo((): DataTableCellFormat => ({ region, density }), [region, density]);
  return <CellFormatContext.Provider value={value}>{children}</CellFormatContext.Provider>;
}

/**
 * The nearest provider's format, with `density` overriding its density. Without a provider: the platform's locale
 * (`en-MY`), the viewer's zone after hydration, and the `default` density.
 */
export function useDataTableCellFormat(density?: DataTableCellDensity): DataTableCellFormat {
  const provided = React.useContext(CellFormatContext);
  const fallbackRegion = useViewerDisplayRegion(PLATFORM_DISPLAY_REGION.locale);
  const format = provided ?? { region: fallbackRegion, density: "default" };
  return density === undefined || density === format.density ? format : { region: format.region, density };
}
