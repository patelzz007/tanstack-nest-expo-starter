"use client";

// ============================================
// data-table-cells/strip/strip-cell.tsx — marks across a period: tiles, images, a swarm on a shared axis, or a span
// ============================================
// PRESETS.md's `strip` renderer (ours): marks on a shared axis across a period — a timeline, a promotion band, a
// lot-score swarm. Four variants, each with its own typed configuration:
// - `tiles` (the default): one tile per period (a week, a month, a fulfilment step), toned and filled by its state;
// - `images`: a few avatars or pictures, initials as the fallback, the rest folded into "+N";
// - `swarm`: the row's values as dots on the column's axis (inspected lots on a 0–100 score);
// - `span`: a bar from a start to an end on the column's axis (a schedule from its start date to its end date).
// The data comes from the row through the variant's accessors, so the cell's own value is not used. Every strip is
// named with what it shows, so neither tone nor position is the only signal.

import type { CellTone, ColumnFormatInput } from "@repo/ui-kit-logic";
import { ColumnFormatSchema, formatCellValue, formatResultText } from "@repo/ui-kit-logic";
import { cn } from "cn";
import * as React from "react";
import { z } from "zod";

import { useDataTableCellFormat, type DataTableCellFormat } from "../shared/cell-format-context";
import { perRowOption, readFiniteNumber } from "../shared/cell-number";
import { CellPlaceholder } from "../shared/cell-placeholder";
import { CELL_CHART_HEIGHT_PX, CELL_CHART_WIDTH_PX, CELL_TEXT_CLASS, TONE_TEXT_CLASS } from "../shared/cell-style";
import type { DataTableCellProps } from "../shared/cell-types";
import { StripSpanMark, StripSwarmMark } from "./strip-axis";
import { MAX_STRIP_ITEMS, readStripAxis, stripWidth } from "./strip-geometry";
import { StripImagesMark, StripTilesMark, type StripImage, type StripTile } from "./strip-tiles";

export type { StripImage, StripTile, StripTileFill } from "./strip-tiles";

/** The strip's shapes. */
export type StripCellVariant = "tiles" | "images" | "swarm" | "span";

/** A strip of tiles, one per period. */
export interface StripTilesCellConfig<TRow> {
  readonly variant?: "tiles" | undefined;
  /** The row's tiles, in order. Only the first `MAX_STRIP_ITEMS` (120) are drawn. */
  readonly tiles: (row: TRow) => readonly StripTile[];
}

/** A strip of images, with an initials fallback and "+N" for the rest. */
export interface StripImagesCellConfig<TRow> {
  readonly variant: "images";
  /** The row's images, in order. Only the first `MAX_STRIP_ITEMS` (120) are read. */
  readonly images: (row: TRow) => readonly StripImage[];
  /** How many images are shown before the rest fold into "+N": a whole number from 1. Default 4. */
  readonly maxVisible?: number | undefined;
  /** `circle` (default) for people, `square` for things such as products. */
  readonly shape?: "circle" | "square" | undefined;
}

/** What every strip on a shared axis takes. */
interface StripAxisCellConfig<TRow> {
  /** The start of the axis every row shares; must be below `max`, else the cell shows the invalid placeholder. */
  readonly min: number;
  /** The end of the axis every row shares. */
  readonly max: number;
  /** The marks' semantic tone, for every row. Default `info`. */
  readonly tone?: CellTone | undefined;
  /** A per-row tone; wins over `tone` when given, and `null` falls back to `info`. */
  readonly toneFor?: ((row: TRow) => CellTone | null | undefined) | undefined;
  /** How the values and the axis are written in the strip's name, e.g. `{ type: "date" }` for epoch ms. Default a number. */
  readonly format?: ColumnFormatInput | undefined;
}

/** The row's values as dots on a shared axis. */
export interface StripSwarmCellConfig<TRow> extends StripAxisCellConfig<TRow> {
  readonly variant: "swarm";
  /** The row's values. Points that are not finite are skipped; only the first `MAX_STRIP_ITEMS` (120) are drawn. */
  readonly points: (row: TRow) => readonly number[];
  /** A reference line across the swarm, such as a pass mark. */
  readonly threshold?: number | undefined;
}

/** A bar from a start to an end on a shared axis. */
export interface StripSpanCellConfig<TRow> extends StripAxisCellConfig<TRow> {
  readonly variant: "span";
  /** Where the row's span starts, e.g. its start date in epoch ms. */
  readonly start: (row: TRow) => number | null | undefined;
  /** Where the row's span ends; before `start`, the cell shows the invalid placeholder. */
  readonly end: (row: TRow) => number | null | undefined;
  /** A marker across every row, such as today. */
  readonly marker?: number | undefined;
}

/** The configuration of {@link StripCell}: one of its four variants. */
export type StripCellConfig<TRow> =
  | StripTilesCellConfig<TRow>
  | StripImagesCellConfig<TRow>
  | StripSwarmCellConfig<TRow>
  | StripSpanCellConfig<TRow>;

/** The default tone of marks on an axis. */
const DEFAULT_STRIP_TONE: CellTone = "info";

/** The images shown before "+N" when the column says nothing, or something that is not a whole number. */
const DEFAULT_MAX_IMAGES = 4;

/** An image limit: a whole number, at least 1. */
const MaxVisibleSchema = z.int().transform((limit): number => Math.max(1, limit));

/** The default way the values of a strip on an axis are written. */
const NUMBER_FORMAT: ColumnFormatInput = { type: "number" };

/** The props every variant's body gets. */
interface StripBodyProps<TRow, TConfig> {
  readonly row: TRow;
  readonly config: TConfig;
  readonly format: DataTableCellFormat;
  readonly className: string | undefined;
}

/** The root every drawn strip sits in. */
function StripRoot({
  variant,
  format,
  className,
  children,
}: {
  readonly variant: StripCellVariant;
  readonly format: DataTableCellFormat;
  readonly className: string | undefined;
  readonly children: React.ReactNode;
}): React.JSX.Element {
  return (
    <span
      data-slot="cell-strip"
      data-variant={variant}
      className={cn("inline-flex max-w-full items-center gap-1", CELL_TEXT_CLASS[format.density], className)}
    >
      {children}
    </span>
  );
}

/** A strip's placeholder (`empty` or `invalid`), sized to the density. */
function StripPlaceholder({
  reason,
  format,
  className,
}: {
  readonly reason: "empty" | "invalid";
  readonly format: DataTableCellFormat;
  readonly className: string | undefined;
}): React.JSX.Element {
  return <CellPlaceholder reason={reason} className={cn(CELL_TEXT_CLASS[format.density], className)} />;
}

/** The `tiles` variant. */
function TilesStrip<TRow>({
  row,
  config,
  format,
  className,
}: StripBodyProps<TRow, StripTilesCellConfig<TRow>>): React.JSX.Element {
  const tiles = config.tiles(row).slice(0, MAX_STRIP_ITEMS);
  if (tiles.length === 0) {
    return <StripPlaceholder reason="empty" format={format} className={className} />;
  }
  return (
    <StripRoot variant="tiles" format={format} className={className}>
      <StripTilesMark tiles={tiles} format={format} />
    </StripRoot>
  );
}

/** The `images` variant. */
function ImagesStrip<TRow>({
  row,
  config,
  format,
  className,
}: StripBodyProps<TRow, StripImagesCellConfig<TRow>>): React.JSX.Element {
  const images = config
    .images(row)
    .slice(0, MAX_STRIP_ITEMS)
    .filter((image) => image.label !== "");
  if (images.length === 0) {
    return <StripPlaceholder reason="empty" format={format} className={className} />;
  }
  const limit = MaxVisibleSchema.safeParse(config.maxVisible);
  return (
    <StripRoot variant="images" format={format} className={className}>
      <StripImagesMark
        images={images}
        shown={limit.success ? limit.data : DEFAULT_MAX_IMAGES}
        shape={config.shape ?? "circle"}
        format={format}
      />
    </StripRoot>
  );
}

/** `amount` written in a strip's axis format, for the format provider's region. */
function useAxisWriter(input: ColumnFormatInput | undefined, format: DataTableCellFormat): (amount: number) => string {
  const spec = React.useMemo(() => ColumnFormatSchema.parse(input ?? NUMBER_FORMAT), [input]);
  return React.useCallback(
    (amount: number): string =>
      formatResultText(formatCellValue(amount, spec, { ...format.region, nowMs: null }), String(amount)),
    [spec, format.region],
  );
}

/** The `swarm` variant. */
function SwarmStrip<TRow>({
  row,
  config,
  format,
  className,
}: StripBodyProps<TRow, StripSwarmCellConfig<TRow>>): React.JSX.Element {
  const write = useAxisWriter(config.format, format);
  const axis = readStripAxis(config.min, config.max);
  const points = config
    .points(row)
    .filter((point) => Number.isFinite(point))
    .slice(0, MAX_STRIP_ITEMS);
  if (axis === null) {
    return <StripPlaceholder reason="invalid" format={format} className={className} />;
  }
  if (points.length === 0) {
    return <StripPlaceholder reason="empty" format={format} className={className} />;
  }
  const tone = perRowOption(row, config.tone, config.toneFor) ?? DEFAULT_STRIP_TONE;
  return (
    <StripRoot variant="swarm" format={format} className={className}>
      <StripSwarmMark
        points={points}
        axis={axis}
        threshold={readFiniteNumber(config.threshold)}
        box={{ width: stripWidth(CELL_CHART_WIDTH_PX[format.density]), height: CELL_CHART_HEIGHT_PX[format.density] }}
        density={format.density}
        toneClass={TONE_TEXT_CLASS[tone]}
        write={write}
      />
    </StripRoot>
  );
}

/** The `span` variant. */
function SpanStrip<TRow>({ row, config, format, className }: StripBodyProps<TRow, StripSpanCellConfig<TRow>>): React.JSX.Element {
  const write = useAxisWriter(config.format, format);
  const axis = readStripAxis(config.min, config.max);
  const start = readFiniteNumber(config.start(row));
  const end = readFiniteNumber(config.end(row));
  if (axis === null) {
    return <StripPlaceholder reason="invalid" format={format} className={className} />;
  }
  if (start === null || end === null) {
    return <StripPlaceholder reason="empty" format={format} className={className} />;
  }
  if (end < start) {
    return <StripPlaceholder reason="invalid" format={format} className={className} />;
  }
  const tone = perRowOption(row, config.tone, config.toneFor) ?? DEFAULT_STRIP_TONE;
  return (
    <StripRoot variant="span" format={format} className={className}>
      <StripSpanMark
        start={start}
        end={end}
        axis={axis}
        marker={readFiniteNumber(config.marker)}
        widthPx={stripWidth(CELL_CHART_WIDTH_PX[format.density])}
        heightPx={Math.round(CELL_CHART_HEIGHT_PX[format.density] * 0.6)}
        toneClass={TONE_TEXT_CLASS[tone]}
        write={write}
      />
    </StripRoot>
  );
}

/**
 * A strip cell: the row's period as tiles or images, or its values or span on the column's shared axis. A row with
 * nothing to draw shows the empty placeholder; an axis whose maximum is not above its minimum, or a span that ends
 * before it starts, shows the invalid one.
 */
export function StripCell<TRow>({
  row,
  config,
  density,
  className,
}: DataTableCellProps<TRow, StripCellConfig<TRow>>): React.JSX.Element {
  const format = useDataTableCellFormat(density);
  switch (config.variant) {
    case undefined:
    case "tiles":
      return <TilesStrip row={row} config={config} format={format} className={className} />;
    case "images":
      return <ImagesStrip row={row} config={config} format={format} className={className} />;
    case "swarm":
      return <SwarmStrip row={row} config={config} format={format} className={className} />;
    case "span":
      return <SpanStrip row={row} config={config} format={format} className={className} />;
  }
}
