"use client";

// ============================================
// data-table-cells/strip/strip-tiles.tsx — a strip of state tiles, and a strip of images
// ============================================
// The `tiles` and `images` variants of the strip renderer. A tile strip is one `img` named with a count of each label
// ("26 items: No promotion 22, Promotion 4"); a state is told apart by its fill (solid, soft or an outline) as well as
// its tone. An image strip shows the first few people or things as avatars, initials when an image is missing, unsafe
// or fails to load, and folds the rest into "+N".

import type { CellTone } from "@repo/ui-kit-logic";
import { Avatar, AvatarFallback, AvatarImage } from "@repo/ui/components/avatar";
import { useUiKitLabels } from "@repo/ui/components/ui-kit-labels-provider";
import { getUserInitials } from "@repo/ui/lib/core/user-initials";
import { cn } from "cn";
import * as React from "react";

import type { DataTableCellFormat } from "../shared/cell-format-context";
import { DEFAULT_DATA_TABLE_CELL_LABELS } from "../shared/cell-labels";
import { CellOverflow } from "../shared/cell-overflow";
import { CELL_AVATAR_CLASS, CELL_CHART_WIDTH_PX, toneClass, TONE_TEXT_CLASS } from "../shared/cell-style";
import type { DataTableCellDensity } from "../shared/cell-types";
import { safeImageSource } from "../shared/safe-url";
import { labelCounts, STRIP_TILE_GAP_PX, stripTileWidth, stripWidth } from "./strip-geometry";

/** How a tile is filled: `solid`, `soft` (a pale fill with an outline) or `outline` only. */
export type StripTileFill = "solid" | "soft" | "outline";

/** One tile of a `tiles` strip: what it means, and how it looks. */
export interface StripTile {
  /** What the tile stands for, such as "Promotion" or "Due"; tiles with the same words are counted together. */
  readonly label: string;
  /** The tile's semantic tone. Default `neutral`. */
  readonly tone?: CellTone | undefined;
  /** The tile's fill; give each state its own, so a state is not told by its tone alone. Default `solid`. */
  readonly fill?: StripTileFill | undefined;
}

/** One tile of an `images` strip: a name, and the image to show for it. */
export interface StripImage {
  /** The person's or thing's name: the tile's accessible words, and the initials when there is no image. */
  readonly label: string;
  /** An image (http, https or a same-site path), or `null` for the initials. */
  readonly image?: string | null | undefined;
}

/** A tile's size, in pixels, at each density. */
const TILE_PX: Readonly<Record<DataTableCellDensity, number>> = { compact: 8, default: 10, spacious: 12 };

/** The classes of a tile of `tone` and `fill`. */
function tileClass(tone: CellTone, fill: StripTileFill): string {
  switch (fill) {
    case "solid":
      return toneClass(tone, "solid");
    case "soft":
      return cn(toneClass(tone, "soft"), "border border-current");
    case "outline":
      return cn(TONE_TEXT_CLASS[tone], "border border-current");
  }
}

/** The props of {@link StripTilesMark}. */
interface StripTilesMarkProps {
  readonly tiles: readonly StripTile[];
  readonly format: DataTableCellFormat;
}

/** A tile strip: one `img`, named with the count of each label, of tiles that shrink to fit a period into the cell. */
export function StripTilesMark({ tiles, format }: StripTilesMarkProps): React.JSX.Element {
  const labels = useUiKitLabels("dataTableCells", DEFAULT_DATA_TABLE_CELL_LABELS);
  const locale = format.region.locale;
  const summary = labelCounts(tiles.map((tile) => tile.label))
    .map(([label, count]) => (count === 1 ? label : labels.labelledValue(label, count.toLocaleString(locale))))
    .join(labels.listSeparator);
  const height = TILE_PX[format.density];
  const width = stripTileWidth(tiles.length, height, stripWidth(CELL_CHART_WIDTH_PX[format.density]));
  return (
    <span
      role="img"
      aria-label={labels.strip(tiles.length, summary)}
      data-slot="cell-strip-tiles"
      className="inline-flex shrink-0 items-center"
      style={{ gap: STRIP_TILE_GAP_PX }}
    >
      {tiles.map((tile, index) => (
        <span
          // The tiles are the row's period, in order: a tile's position is its identity.
          key={String(index)}
          data-slot="cell-strip-tile"
          data-fill={tile.fill ?? "solid"}
          className={cn("box-border block shrink-0 rounded-[1px]", tileClass(tile.tone ?? "neutral", tile.fill ?? "solid"))}
          style={{ width, height }}
        />
      ))}
    </span>
  );
}

/** The props of {@link StripImagesMark}. */
interface StripImagesMarkProps {
  readonly images: readonly StripImage[];
  readonly shown: number;
  readonly shape: "circle" | "square";
  readonly format: DataTableCellFormat;
}

/** An image strip: the first `shown` images (initials as the fallback), named together, and "+N" for the rest. */
export function StripImagesMark({ images, shown, shape, format }: StripImagesMarkProps): React.JSX.Element {
  const labels = useUiKitLabels("dataTableCells", DEFAULT_DATA_TABLE_CELL_LABELS);
  const visible = images.slice(0, shown);
  const hidden = images.slice(shown).map((image) => image.label);
  const radius = shape === "square" ? "rounded-md after:rounded-md" : "rounded-full";
  return (
    <>
      <span
        role="img"
        aria-label={labels.strip(visible.length, visible.map((image) => image.label).join(labels.listSeparator))}
        data-slot="cell-strip-images"
        className="inline-flex shrink-0 items-center gap-0.5"
      >
        {visible.map((image, index) => {
          const source = image.image === null || image.image === undefined ? null : safeImageSource(image.image);
          return (
            <Avatar
              // Names may repeat, and the list is the row's own: its position is its identity.
              key={`${String(index)}-${image.label}`}
              data-slot="cell-strip-image"
              className={cn("shrink-0", CELL_AVATAR_CLASS[format.density], radius)}
              aria-hidden="true"
            >
              {source === null ? null : <AvatarImage src={source.href} alt="" className="object-cover" />}
              <AvatarFallback className={radius}>{getUserInitials(image.label)}</AvatarFallback>
            </Avatar>
          );
        })}
      </span>
      <CellOverflow hidden={hidden} locale={format.region.locale} density={format.density} />
    </>
  );
}
