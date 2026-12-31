"use client";

// ============================================
// data-table-cells/avatar/avatar-cell.tsx — an image with an initials fallback, and a name
// ============================================

import { Avatar, AvatarFallback, AvatarImage } from "@repo/ui/components/avatar";
import { getUserInitials } from "@repo/ui/lib/core/user-initials";
import { cn } from "cn";
import * as React from "react";
import { z } from "zod";

import { useDataTableCellFormat } from "../shared/cell-format-context";
import { CellPlaceholder } from "../shared/cell-placeholder";
import { CELL_TEXT_CLASS } from "../shared/cell-style";
import type { DataTableCellDensity, DataTableCellProps } from "../shared/cell-types";
import { safeImageSource } from "../shared/safe-url";

/** What an avatar cell shows besides its value, which is the name. */
export interface AvatarCellConfig<TRow> {
  /** The image of each row (http, https or a same-site path), or `null` for the initials. */
  readonly imageFor?: ((row: TRow) => string | null) | undefined;
  /** The name of each row, when it differs from the value. */
  readonly nameFor?: ((row: TRow) => string) | undefined;
  /** A second line under the name, such as an email. */
  readonly descriptionFor?: ((row: TRow) => string) | undefined;
  /** Show the name beside the image. Default true; without it the name is still read by screen readers. */
  readonly showName?: boolean | undefined;
  /** `circle` (default) for people, `square` for things such as products or flags. */
  readonly shape?: "circle" | "square" | undefined;
}

/** The avatar's size at each density. */
const AVATAR_SIZE_CLASS: Readonly<Record<DataTableCellDensity, string>> = {
  compact: "size-5 text-[0.5rem]",
  default: "size-6 text-[0.625rem]",
  spacious: "size-8 text-xs",
};

/**
 * An avatar (spec §5.9 "Avatar: image and fallback"): the image when it is safe to load and loads, else the name's
 * initials. The image is decorative beside the name; with the name hidden, it is the name's only visible sign and the
 * name stays in the accessible text.
 */
export function AvatarCell<TRow>({
  row,
  value,
  config,
  density,
  className,
}: DataTableCellProps<TRow, AvatarCellConfig<TRow>>): React.JSX.Element {
  const format = useDataTableCellFormat(density);
  const name = z
    .string()
    .min(1)
    .safeParse(config.nameFor === undefined ? value : config.nameFor(row));
  if (!name.success) {
    return (
      <CellPlaceholder
        reason={value === null || value === undefined ? "empty" : "invalid"}
        className={cn(CELL_TEXT_CLASS[format.density], className)}
      />
    );
  }
  const image = config.imageFor === undefined ? null : config.imageFor(row);
  const source = image === null ? null : safeImageSource(image);
  const showName = config.showName ?? true;
  const radius = config.shape === "square" ? "rounded-md after:rounded-md" : "rounded-full";
  const description = config.descriptionFor?.(row);
  return (
    <span
      data-slot="cell-avatar"
      className={cn("inline-flex max-w-full min-w-0 items-center gap-2", CELL_TEXT_CLASS[format.density], className)}
    >
      <Avatar className={cn("shrink-0", AVATAR_SIZE_CLASS[format.density], radius)} aria-hidden="true">
        {source === null ? null : <AvatarImage src={source.href} alt="" className="object-cover" />}
        <AvatarFallback className={radius}>{getUserInitials(name.data)}</AvatarFallback>
      </Avatar>
      <span className={cn("flex min-w-0 flex-col", !showName && "sr-only")}>
        <span className="truncate">{name.data}</span>
        {description === undefined ? null : <span className="truncate text-muted-foreground">{description}</span>}
      </span>
    </span>
  );
}
