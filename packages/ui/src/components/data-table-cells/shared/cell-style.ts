// ============================================
// data-table-cells/shared/cell-style.ts — density sizes and semantic tones as classes
// ============================================
// The table cell owns its padding; a renderer only sizes its own content to the density. Tones are the design
// system's semantic tokens (the same as `StatusBadge`), so a conditional-formatting rule or a negative amount never
// carries a raw colour.

import type { CellTone, ResolvedCellStyle, TextWeight, ToneSurface } from "@repo/ui-kit-logic";
import { cn } from "cn";

import type { DataTableCellDensity } from "./cell-types";

/** The text size of a cell's content at each density. */
export const CELL_TEXT_CLASS: Readonly<Record<DataTableCellDensity, string>> = {
  compact: "text-xs",
  default: "text-sm",
  spacious: "text-sm",
};

/** The height, in pixels, of an in-cell chart (sparkline, bar, progress) at each density. */
export const CELL_CHART_HEIGHT_PX: Readonly<Record<DataTableCellDensity, number>> = {
  compact: 14,
  default: 18,
  spacious: 24,
};

/** The width, in pixels, of an in-cell chart at each density. */
export const CELL_CHART_WIDTH_PX: Readonly<Record<DataTableCellDensity, number>> = {
  compact: 64,
  default: 80,
  spacious: 96,
};

/** The size of an icon or avatar in a cell at each density. */
export const CELL_ICON_CLASS: Readonly<Record<DataTableCellDensity, string>> = {
  compact: "size-3",
  default: "size-3.5",
  spacious: "size-4",
};

/** The size of an avatar or image tile in a cell at each density, with the initials' text size. */
export const CELL_AVATAR_CLASS: Readonly<Record<DataTableCellDensity, string>> = {
  compact: "size-5 text-[0.5rem]",
  default: "size-6 text-[0.625rem]",
  spacious: "size-8 text-xs",
};

/** A tone as the colour of text. */
export const TONE_TEXT_CLASS: Readonly<Record<CellTone, string>> = {
  success: "text-success-foreground",
  warning: "text-warning-foreground",
  danger: "text-destructive-foreground",
  info: "text-info-foreground",
  neutral: "text-foreground",
  muted: "text-muted-foreground",
};

/** A tone as a soft fill behind text. */
const TONE_SOFT_CLASS: Readonly<Record<CellTone, string>> = {
  success: "bg-success-soft text-success-foreground",
  warning: "bg-warning-soft text-warning-foreground",
  danger: "bg-destructive-soft text-destructive-foreground",
  info: "bg-info-soft text-info-foreground",
  neutral: "bg-muted text-foreground",
  muted: "bg-muted/60 text-muted-foreground",
};

/** A tone as a solid fill. */
const TONE_SOLID_CLASS: Readonly<Record<CellTone, string>> = {
  success: "bg-success-foreground text-background",
  warning: "bg-warning-foreground text-background",
  danger: "bg-destructive-foreground text-background",
  info: "bg-info-foreground text-background",
  neutral: "bg-foreground text-background",
  muted: "bg-muted-foreground text-background",
};

/** A tone as the fill of an SVG mark (`currentColor` keeps it in step with the text tone). */
export const TONE_FILL_CLASS: Readonly<Record<CellTone, string>> = {
  success: "fill-success-foreground",
  warning: "fill-warning-foreground",
  danger: "fill-destructive-foreground",
  info: "fill-info-foreground",
  neutral: "fill-foreground",
  muted: "fill-muted-foreground",
};

/** A text weight's class. */
const WEIGHT_CLASS: Readonly<Record<TextWeight, string>> = { regular: "font-normal", strong: "font-semibold" };

/** The classes of a tone on a surface (text when no surface is named). */
export function toneClass(tone: CellTone, surface: ToneSurface | null = null): string {
  switch (surface ?? "text") {
    case "text":
      return TONE_TEXT_CLASS[tone];
    case "soft":
      return TONE_SOFT_CLASS[tone];
    case "solid":
      return TONE_SOLID_CLASS[tone];
  }
}

/** The classes of a resolved conditional style; empty when nothing matched. */
export function resolvedStyleClass(style: ResolvedCellStyle): string {
  return cn(
    style.tone === null ? null : toneClass(style.tone, style.surface),
    style.weight === null ? null : WEIGHT_CLASS[style.weight],
  );
}
