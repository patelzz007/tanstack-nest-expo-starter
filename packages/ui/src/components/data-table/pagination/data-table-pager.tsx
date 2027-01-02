"use client";
"use no memo";
// The React Compiler leaves this module alone (ADR-0037): TanStack's table changes in place, so a memoised read of it
// would go stale.

// The DataTable's pager (spec §5.2): the rows on screen ("1–50 of 200", "1–50 of many" when the server does not
// count), a page-size select, and first, previous, next and last buttons. Buttons that lead nowhere stay focusable
// but disabled, so focus never drops to the page at the last page. Each move is announced politely. Offset pages are
// opened by number; cursor pages by the cursor the server gave, with the cursors passed kept to go back.

import type { GridAnalyticsChildren } from "@repo/contracts";
import { Button } from "@repo/ui/components/button";
import {
  type PagerHistory,
  type PagerInput,
  type PagerMove,
  firstPageOf,
  pageAnnouncementOf,
  pagerStep,
  pagerViewOf,
} from "@repo/ui/internal/data-grid/features/pagination/pager-model";
import type { PaginationLabels } from "@repo/ui/internal/data-grid/features/pagination/pagination-labels";
import type { GridView } from "@repo/ui/internal/data-grid/grid-runtime";
import type { RowData } from "@tanstack/react-table";
import { ChevronLeftIcon, ChevronRightIcon, ChevronsLeftIcon, ChevronsRightIcon } from "lucide-react";
import * as React from "react";

import { DataTableChoice, type DataTableChoiceOption } from "../choice/data-table-choice";
import { useFirstPageOnQueryChange } from "./use-first-page-on-query-change";

/** The props of `DataTablePager`. */
export interface DataTablePagerProps<TData extends RowData> {
  readonly view: GridView<TData>;
  readonly labels: PaginationLabels;
  /** The sizes the select offers; the current size is added when it is not among them. */
  readonly pageSizes: readonly number[];
}

/** The sizes to offer: the feature's, with the current one, in order. */
function sizesWith(pageSizes: readonly number[], current: number): readonly number[] {
  return [...new Set([...pageSizes, current])].toSorted((a: number, b: number): number => a - b);
}

/** One of the pager's buttons. */
function PagerButton({
  name,
  enabled,
  onClick,
  children,
}: {
  readonly name: string;
  readonly enabled: boolean;
  readonly onClick: () => void;
  readonly children: React.ReactNode;
}): React.JSX.Element {
  return (
    <Button
      variant="outline"
      size="icon-sm"
      aria-label={name}
      disabled={!enabled}
      focusableWhenDisabled
      onClick={onClick}
      className="[&_svg]:rtl:-scale-x-100"
    >
      {children}
    </Button>
  );
}

/** How many children a page of the top level holds: groups, or records when the view has no levels. */
function topLevelCount<TRow>(children: GridAnalyticsChildren<TRow>): number {
  return children.kind === "groups" ? children.groups.length : children.rows.length;
}

/** The pager below the table. */
export function DataTablePager<TData extends RowData>(props: DataTablePagerProps<TData>): React.JSX.Element {
  const { view, labels, pageSizes } = props;
  const { table, runtime } = view;
  const { state, data, update, announce } = runtime;
  const { pagination } = state;
  const { pageSize } = pagination;
  const [history, setHistory] = React.useState<PagerHistory>([null]);
  const sizeId = React.useId();
  const resetHistory = React.useCallback((): void => setHistory([null]), []);
  useFirstPageOnQueryChange(runtime, resetHistory);

  // A server's grouped view paged by number pages its top level: its groups are what the pager counts.
  const shown = view.analytics?.request.topPage === undefined ? undefined : view.analytics.answer;
  const input: PagerInput = {
    rowsOnPage: shown === undefined ? table.getRowModel().rows.length : topLevelCount(shown.children),
    total: shown === undefined ? data.total : shown.childCount,
    nextCursor: data.nextCursor,
    history,
  };
  const pager = pagerViewOf(pagination, input);

  /** Opens the page a button leads to and says which it is. */
  const go = (move: PagerMove, name: string): void => {
    const step = pagerStep(pagination, move, pager, input);
    setHistory(step.history);
    update("pagination", step.pagination, "user");
    announce(pageAnnouncementOf(step.pagination, step.history, data.total, labels, name));
  };

  /** Takes the chosen page size, from the first page. */
  const onSizeChange = (value: string): void => {
    const size = Number(value);
    setHistory([null]);
    update("pagination", firstPageOf(pagination, size), "user");
    announce(labels.pageSizeChanged(size));
  };

  const { range } = pager;
  return (
    <div
      data-slot="data-table-pager"
      className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-sm print:hidden"
    >
      <p data-slot="data-table-pager-range" className="text-muted-foreground tabular-nums">
        {range === null
          ? pager.rowsOnPage === 0
            ? null
            : labels.pageRows(pager.rowsOnPage)
          : labels.range(range.from, range.to, pager.total)}
      </p>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="flex items-center gap-2">
          <label htmlFor={sizeId} className="text-muted-foreground">
            {labels.rowsPerPage}
          </label>
          <DataTableChoice
            id={sizeId}
            className="w-20 tabular-nums"
            value={String(pageSize)}
            onPick={(option: DataTableChoiceOption): void => onSizeChange(option.value)}
            options={sizesWith(pageSizes, pageSize).map((size: number): DataTableChoiceOption => ({
              value: String(size),
              label: String(size),
            }))}
          />
        </div>
        <nav aria-label={labels.navigation} className="flex items-center gap-1">
          <PagerButton name={labels.firstPage} enabled={pager.canFirst} onClick={() => go("first", labels.firstPage)}>
            <ChevronsLeftIcon aria-hidden />
          </PagerButton>
          <PagerButton name={labels.previousPage} enabled={pager.canPrevious} onClick={() => go("previous", labels.previousPage)}>
            <ChevronLeftIcon aria-hidden />
          </PagerButton>
          <span data-slot="data-table-pager-page" className="min-w-16 px-2 text-center tabular-nums">
            {pager.page === null ? null : labels.page(pager.page, pager.pageCount)}
          </span>
          <PagerButton name={labels.nextPage} enabled={pager.canNext} onClick={() => go("next", labels.nextPage)}>
            <ChevronRightIcon aria-hidden />
          </PagerButton>
          {pagination.kind === "offset" ? (
            <PagerButton name={labels.lastPage} enabled={pager.canLast} onClick={() => go("last", labels.lastPage)}>
              <ChevronsRightIcon aria-hidden />
            </PagerButton>
          ) : null}
        </nav>
      </div>
    </div>
  );
}
