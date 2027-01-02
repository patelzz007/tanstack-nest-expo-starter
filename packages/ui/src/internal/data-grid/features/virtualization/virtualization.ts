// The virtualisation feature (spec §5.11, ADR-0048). Only the rows, and with `columns` the scrolling columns, inside
// the viewport are mounted; spacers stand in for the rest. The renderer does the windowing on TanStack Virtual's core
// `Virtualizer` (through `useCoreVirtualizer`), in the same table as every other feature: the sticky header, the
// pinned rows and the pinned columns stay outside the window, rows may differ in height (each is measured), and the
// focused row is put back when the window brings it back. This module only says how to window.

import { columnSizingFeature } from "@tanstack/react-table";

import type { GridFeature } from "../../grid-feature";

/** How the rows are windowed. */
export interface VirtualRowsOptions {
  /** A row's height before it is measured, in pixels; by density otherwise (33, 41 or 53). */
  readonly estimateSize?: number;
  /** Rows mounted beyond each edge of the viewport; 8 by default. */
  readonly overscan?: number;
}

/** How the columns are windowed. */
export interface VirtualColumnsOptions {
  /** Columns mounted beyond each edge of the viewport; 2 by default. */
  readonly overscan?: number;
}

/** The virtualisation feature's options. */
export interface VirtualizationOptions {
  /** Window the rows; on by default. */
  readonly rows?: boolean | VirtualRowsOptions;
  /** Window the scrolling columns too (pinned columns always stay mounted); off by default. */
  readonly columns?: boolean | VirtualColumnsOptions;
  /**
   * The viewport's height in pixels when the table gives no `maxHeight`; 480 by default. A window needs a bounded
   * height, and the server and the first browser render use it, so their markup matches.
   */
  readonly height?: number;
  /** The viewport's width the server renders the column window for; 1024 by default. */
  readonly width?: number;
}

/** What the renderer reads to window the table. */
export interface VirtualizationConfig {
  readonly rows: { readonly estimateSize: number | null; readonly overscan: number } | null;
  readonly columns: { readonly overscan: number } | null;
  readonly height: number;
  readonly width: number;
}

declare module "../../grid-types" {
  interface GridFeatureConfig {
    readonly virtualization?: VirtualizationConfig;
  }
}

/** The default rows mounted beyond each edge. */
const ROW_OVERSCAN = 8;
/** The default columns mounted beyond each edge. */
const COLUMN_OVERSCAN = 2;

/** The options of one axis, `true` meaning the defaults and `false` none. */
function axisOf<TOptions extends object>(value: boolean | TOptions, fallback: TOptions): TOptions | null {
  if (value === false) return null;
  return value === true ? fallback : { ...fallback, ...value };
}

/** Mounts only what the viewport shows: rows, and optionally columns. */
export function virtualization(options: VirtualizationOptions = {}): GridFeature {
  const rows = axisOf<VirtualRowsOptions>(options.rows ?? true, {});
  const columns = axisOf<VirtualColumnsOptions>(options.columns ?? false, {});
  const config: VirtualizationConfig = {
    rows: rows === null ? null : { estimateSize: rows.estimateSize ?? null, overscan: rows.overscan ?? ROW_OVERSCAN },
    columns: columns === null ? null : { overscan: columns.overscan ?? COLUMN_OVERSCAN },
    height: options.height ?? 480,
    width: options.width ?? 1024,
  };
  return {
    id: "virtualization",
    requires: [],
    // A column window needs each column's width before it is mounted.
    tableFeatures: columns === null ? {} : { columnSizingFeature },
    config: { virtualization: config },
  };
}
