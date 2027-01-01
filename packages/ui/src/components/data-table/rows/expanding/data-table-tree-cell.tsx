"use client";
"use no memo";
// The React Compiler leaves this module alone (ADR-0037): TanStack's table changes in place, so a memoised read of it
// would go stale.

// The first data cell of a tree row (spec §5.8 "tree rows", "nested rows"): indented by the row's depth, with a toggle
// before the cell's own content when the row has children. The toggle is a button, so Enter and Space open and close
// it; ArrowRight opens it, and ArrowLeft closes it or, on a closed row, moves to the parent's toggle, as in a tree. A
// row without children keeps the toggle's room, so the names line up. A screen reader hears the row's level and its
// place among its siblings after the cell's text: `aria-level` and its kin are valid on the rows of a treegrid only,
// and the DataTable is a table unless keyboard navigation makes it a treegrid, when the rows carry them instead.
//
// Of a server tree (#51, D3) an open row's children are read when it opens: its toggle turns while they load, and a
// read that failed says so beside the row's name, with a button to read them again. A row kept only because a row
// under it matches the filter or search is muted, and a screen reader hears why.

import type { ExpandingLabels } from "@repo/ui/internal/data-grid/features/expanding/expanding-labels";
import { useGridRuntime } from "@repo/ui/internal/data-grid/grid-runtime";
import { Button } from "@repo/ui/components/button";
import { Spinner } from "@repo/ui/components/spinner";
import type { GridTableFeatures } from "@repo/ui/internal/data-grid/grid-types";
import type { Row, RowData } from "@tanstack/react-table";
import { cn } from "cn";
import { ChevronRightIcon } from "lucide-react";
import type * as React from "react";

/** The cell's inline style: the row's depth, which the indent multiplies. */
type TreeCellStyle = React.CSSProperties & Readonly<Record<"--data-table-depth", string>>;

/** A row's place in the tree: its level (1 at the top) and its place among its siblings. */
export interface DataTableTreePosition {
  readonly level: number;
  readonly posInSet: number;
  readonly setSize: number;
}

/** The props of `DataTableTreeCell`. */
export interface DataTableTreeCellProps<TData extends RowData> {
  readonly row: Row<GridTableFeatures, TData>;
  readonly labels: ExpandingLabels;
  /** The row's name, for the toggle's name. */
  readonly label: string;
  readonly position: DataTableTreePosition;
  readonly children: React.ReactNode;
}

/** The toggle of the row `rowId` in the same table, if it has one. */
function toggleOf(from: HTMLElement, rowId: string): HTMLElement | undefined {
  const table = from.closest("table");
  return [...from.ownerDocument.querySelectorAll<HTMLElement>('[data-slot="data-table-tree-toggle"]')].find(
    (toggle: HTMLElement): boolean => toggle.dataset.rowId === rowId && toggle.closest("table") === table,
  );
}

/** A tree row's first cell: its indent, its toggle, the cell's content and its place in the tree. */
export function DataTableTreeCell<TData extends RowData>(props: DataTableTreeCellProps<TData>): React.JSX.Element {
  const { row, labels, label, position, children } = props;
  const expanded = row.getIsExpanded();
  // With keyboard navigation the table is a treegrid, whose rows carry aria-level and its kin; the words are then
  // only for a plain table, whose rows may not.
  const runtime = useGridRuntime();
  const treegrid = runtime.features.has("keyboardNavigation");
  const load = expanded ? (runtime.data.tree?.loadOf(row.id) ?? null) : null;
  const context = runtime.data.tree?.nodeOf(row.id)?.matched === false;
  const loading = load?.status === "loading";
  const style: TreeCellStyle = { "--data-table-depth": String(row.depth) };

  /** Opens with ArrowRight; closes with ArrowLeft, or moves to the parent's toggle when already closed. */
  const onKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>): void => {
    if (event.key === "ArrowRight" && !expanded) {
      event.preventDefault();
      row.toggleExpanded(true);
      return;
    }
    if (event.key !== "ArrowLeft") return;
    if (expanded) {
      event.preventDefault();
      row.toggleExpanded(false);
      return;
    }
    const parent = row.parentId === undefined ? undefined : toggleOf(event.currentTarget, row.parentId);
    if (parent === undefined) return;
    event.preventDefault();
    parent.focus();
  };

  return (
    <span
      data-slot="data-table-tree-cell"
      className="inline-flex max-w-full min-w-0 items-center gap-1 ps-[calc(var(--data-table-depth)*1.25rem)] align-middle"
      style={style}
    >
      {row.getCanExpand() ? (
        <button
          type="button"
          data-slot="data-table-tree-toggle"
          data-row-id={row.id}
          aria-expanded={expanded}
          aria-busy={loading ? true : undefined}
          aria-label={labels.expand(label)}
          onClick={(): void => row.toggleExpanded()}
          onKeyDown={onKeyDown}
          className={cn(
            "inline-flex size-6 shrink-0 items-center justify-center rounded-sm text-muted-foreground motion-safe:transition-colors",
            "outline-none hover:bg-accent hover:text-accent-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-hidden",
          )}
        >
          {loading ? (
            <Spinner aria-hidden className="size-4" />
          ) : (
            <ChevronRightIcon
              aria-hidden
              className={cn(
                "size-4 motion-safe:transition-transform motion-safe:duration-200",
                expanded ? "rotate-90" : "rtl:-scale-x-100",
              )}
            />
          )}
        </button>
      ) : (
        <span aria-hidden className="inline-block size-6 shrink-0" />
      )}
      <span className={cn("min-w-0 truncate", context && "text-muted-foreground")}>{children}</span>
      {context ? <span className="sr-only">{`, ${labels.contextRow}`}</span> : null}
      {treegrid ? null : (
        <span className="sr-only">{`, ${labels.position(position.level, position.posInSet, position.setSize)}`}</span>
      )}
      {loading ? <span className="sr-only">{labels.loadingChildren(label)}</span> : null}
      {load?.status === "error" ? (
        <span data-slot="data-table-tree-error" className="inline-flex shrink-0 items-center gap-1 text-xs text-destructive">
          <span>{labels.childrenFailed(label)}</span>
          <Button variant="link" size="xs" aria-label={labels.retryChildren(label)} onClick={(): void => load.retry()}>
            {runtime.labels.retry}
          </Button>
        </span>
      ) : null}
    </span>
  );
}
