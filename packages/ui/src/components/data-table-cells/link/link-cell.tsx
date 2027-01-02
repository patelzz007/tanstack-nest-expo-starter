"use client";

// ============================================
// data-table-cells/link/link-cell.tsx — safe navigation
// ============================================

import { useUiKitLabels } from "@repo/ui/components/ui-kit-labels-provider";
import { cn } from "cn";
import { ExternalLink } from "lucide-react";
import * as React from "react";
import { z } from "zod";

import { useDataTableCellFormat } from "../shared/cell-format-context";
import { DEFAULT_DATA_TABLE_CELL_LABELS } from "../shared/cell-labels";
import { CellPlaceholder } from "../shared/cell-placeholder";
import { CELL_ICON_CLASS, CELL_TEXT_CLASS } from "../shared/cell-style";
import type { DataTableCellProps } from "../shared/cell-types";
import { safeLinkHref } from "../shared/safe-url";

/** Where a link cell goes and how it opens. */
export interface LinkCellConfig<TRow> {
  /** The address of each row. Only http, https, mailto and same-site paths become links. */
  readonly hrefFor: (row: TRow) => string;
  /** The words of each row, when they differ from the value. */
  readonly labelFor?: ((row: TRow) => string) | undefined;
  /** Open in a new tab (announced to screen readers). Default false. */
  readonly newTab?: boolean | undefined;
}

/**
 * A link (spec §5.9 "Link: safe navigation"). An address that is not safe (`javascript:`, `data:`, a protocol-relative
 * address) renders as plain text, never as a link. Every link to another site carries `rel="noopener noreferrer"`.
 */
export function LinkCell<TRow>({
  row,
  value,
  config,
  density,
  className,
}: DataTableCellProps<TRow, LinkCellConfig<TRow>>): React.JSX.Element {
  const format = useDataTableCellFormat(density);
  const labels = useUiKitLabels("dataTableCells", DEFAULT_DATA_TABLE_CELL_LABELS);
  const textClass = CELL_TEXT_CLASS[format.density];
  const text = z
    .string()
    .min(1)
    .safeParse(config.labelFor === undefined ? value : config.labelFor(row));
  if (!text.success) {
    return (
      <CellPlaceholder
        reason={value === null || value === undefined ? "empty" : "invalid"}
        className={cn(textClass, className)}
      />
    );
  }
  const href = safeLinkHref(config.hrefFor(row));
  if (href === null) {
    return (
      <span data-slot="cell-link" data-unsafe="" className={cn(textClass, className)}>
        {text.data}
      </span>
    );
  }
  const newTab = config.newTab === true;
  return (
    <a
      data-slot="cell-link"
      href={href.href}
      rel={href.kind === "external" ? "noopener noreferrer" : undefined}
      target={newTab ? "_blank" : undefined}
      className={cn(
        "inline-flex max-w-full items-center gap-1 text-primary underline-offset-4 hover:underline focus-visible:rounded-xs focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden",
        textClass,
        className,
      )}
    >
      <span className="truncate">{text.data}</span>
      {newTab ? (
        <>
          <ExternalLink className={cn(CELL_ICON_CLASS[format.density], "shrink-0 rtl:-scale-x-100")} aria-hidden="true" />{" "}
          <span className="sr-only">{labels.opensInNewTab}</span>
        </>
      ) : null}
    </a>
  );
}
