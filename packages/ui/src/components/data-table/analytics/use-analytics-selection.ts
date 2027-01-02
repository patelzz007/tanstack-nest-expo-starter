"use client";

// Selection in the grouped view (#51, round 2, answer 56): the domain's `AnalyticsSelection` (records, whole groups and
// everything, picked or taken back out) held for the view's query and grouping, and the bulk bar's view of it. A
// group's tick selects every record it matches on the server, loaded or not, open or closed, so the bulk bar's target
// is the domain's query, never the loaded rows. A tick that no query could carry is refused and said, so the count a
// person confirms is always what the action reaches. Each change is announced through the grid's one live region.

import type { GridMatch } from "@repo/contracts";
import {
  analyticsGroupCheck,
  analyticsSelectionCount,
  analyticsSelectionTarget,
  emptyAnalyticsSelection,
  isAnalyticsRowSelected,
  toggleAnalyticsGroup,
  toggleAnalyticsRow,
  type AnalyticsCheck,
  type AnalyticsSelection,
  type AnalyticsSelectionGroup,
  type GroupKey,
} from "@repo/ui-kit-logic";
import type { GridBulkActionPlan, GridRuntime, GridSelectionModel, GridView } from "@repo/ui/internal/data-grid";
import type { RowData } from "@tanstack/react-table";
import * as React from "react";

/** What the view's selection needs. */
export interface AnalyticsSelectionInput {
  /** The query and grouping the selection belongs to; a new key starts it empty. */
  readonly key: string;
  readonly match: GridMatch;
  /** The field that names a record on the server. */
  readonly idField: string;
  readonly runtime: GridRuntime;
  /** What is said after a change: the count selected. */
  readonly selectedCount: (count: number) => string;
  /** What is said when a tick is refused. */
  readonly tooComplex: string;
}

/** The view's selection: how each group and record shows, the ticks, and the bulk action's plan. */
export interface AnalyticsSelectionHandle {
  readonly checkOf: (path: readonly GroupKey[]) => AnalyticsCheck;
  readonly isRowSelected: (rowId: string, path: readonly GroupKey[]) => boolean;
  readonly toggleGroup: (group: AnalyticsSelectionGroup) => void;
  readonly toggleRow: (rowId: string, path: readonly GroupKey[]) => void;
  /** The bulk action's target and the count to confirm, or `null` when nothing is selected. */
  readonly plan: GridBulkActionPlan | null;
  readonly count: number;
  readonly clear: () => void;
}

/** The selection of the grouped view. */
export function useAnalyticsSelection(input: AnalyticsSelectionInput): AnalyticsSelectionHandle {
  const { key, match, idField, runtime } = input;
  const [held, setHeld] = React.useState<AnalyticsSelection>(() => emptyAnalyticsSelection(key));
  // A new filter, search or grouping ends the selection, as the plain table's.
  const selection = held.key === key ? held : emptyAnalyticsSelection(key);
  if (held.key !== key) setHeld(selection);

  /** Keeps `next` when a query can carry it, and says so; otherwise keeps what there was, and says why. */
  const apply = (next: AnalyticsSelection): void => {
    const target = analyticsSelectionTarget(next, match, idField);
    if (target !== null && !target.ok) {
      runtime.announce(input.tooComplex);
      return;
    }
    setHeld(next);
    runtime.announce(input.selectedCount(analyticsSelectionCount(next)));
  };

  const result = analyticsSelectionTarget(selection, match, idField);
  const plan: GridBulkActionPlan | null =
    result === null || !result.ok
      ? null
      : {
          target: result.value,
          confirmation:
            result.value.kind === "all-matching" ? { queryKey: result.value.queryKey, count: result.value.count } : null,
        };

  return {
    checkOf: (path: readonly GroupKey[]): AnalyticsCheck => analyticsGroupCheck(selection, path),
    isRowSelected: (rowId: string, path: readonly GroupKey[]): boolean => isAnalyticsRowSelected(selection, rowId, path),
    toggleGroup: (group: AnalyticsSelectionGroup): void => apply(toggleAnalyticsGroup(selection, group)),
    toggleRow: (rowId: string, path: readonly GroupKey[]): void => apply(toggleAnalyticsRow(selection, rowId, path)),
    plan,
    count: analyticsSelectionCount(selection),
    clear: (): void => setHeld(emptyAnalyticsSelection(key)),
  };
}

/**
 * The grid as the bulk bar sees it in the grouped view: its plan is the view's selection, clearing the selection
 * clears the view's, and everything else is the grid's own.
 */
export function analyticsBulkView<TData extends RowData>(
  view: GridView<TData>,
  selection: AnalyticsSelectionHandle,
): GridView<TData> {
  const { runtime } = view;
  const model: GridSelectionModel = { ...runtime.selection, plan: (): GridBulkActionPlan | null => selection.plan };
  const update: GridRuntime["update"] = (slice, updater, source) => {
    if (slice === "rowSelection") {
      selection.clear();
      return;
    }
    runtime.update(slice, updater, source);
  };
  return { table: view.table, runtime: { ...runtime, selection: model, update } };
}
