"use client";

// The filter builder (#51, FIL-012, FIL-013, spec §5.4): a button that says how many conditions the filter holds, and
// a dialog that edits a copy of it as nested AND/OR groups. Nothing changes until Apply; Cancel or Escape leave the
// filter as it was. Apply with a condition that still needs something keeps the dialog open, marks each such
// condition and says how many there are. Day conditions on instant columns are days in the viewer's zone (ADR-0038).

import type { GridFilterGroup } from "@repo/contracts";
import { Button } from "@repo/ui/components/button";
import {
  type FocusTarget,
  FilterGroupEditor,
  type FilterTreeContext,
} from "@repo/ui/components/data-table/filter-builder/filter-builder-group";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@repo/ui/components/dialog";
import {
  type FilterBuilderLabels,
  resolveFilterBuilderLabels,
} from "@repo/ui/internal/data-grid/features/filter-builder/filter-builder-labels";
import {
  countDraftConditions,
  type DraftEdit,
  type DraftProblem,
  editFilterDraft,
  type FilterBuilderField,
  type FilterDraft,
  readFilterDraft,
  writeFilterDraft,
} from "@repo/ui/internal/data-grid/features/filter-builder/filter-draft";
import { ListFilterIcon } from "lucide-react";
import * as React from "react";

/** The props of `DataTableFilterBuilder`. */
export interface DataTableFilterBuilderProps {
  /** The columns a condition can be on. */
  readonly fields: readonly FilterBuilderField[];
  /** The filter applied now; `null` when there is none. */
  readonly filter: GridFilterGroup | null;
  /** The viewer's IANA zone, for day conditions on instant columns. */
  readonly timeZone: string;
  /** Called with the filter Apply writes; `null` when every condition was removed. */
  readonly onApply: (filter: GridFilterGroup | null) => void;
  readonly labels?: Partial<FilterBuilderLabels> | undefined;
}

/** The filter builder's button and dialog. */
export function DataTableFilterBuilder({
  fields,
  filter,
  timeZone,
  onApply,
  labels: labelsProp,
}: DataTableFilterBuilderProps): React.JSX.Element {
  const labels = resolveFilterBuilderLabels(labelsProp);
  const context = React.useMemo(() => ({ fields, timeZone }), [fields, timeZone]);
  const applied = React.useMemo((): FilterDraft => readFilterDraft(filter, context), [filter, context]);
  const [open, setOpen] = React.useState(false);
  const [draft, setDraft] = React.useState<FilterDraft>(applied);
  const [problems, setProblems] = React.useState<ReadonlyMap<string, DraftProblem> | null>(null);
  const [focus, setFocus] = React.useState<FocusTarget | null>(null);

  /** Opens on a fresh copy of the applied filter, or closes and drops the copy. */
  const changeOpen = (next: boolean): void => {
    if (next) {
      setDraft(applied);
      setProblems(null);
      setFocus(null);
    }
    setOpen(next);
  };

  /** Applies an edit; once Apply has found problems, they are found again so a fixed one goes away. */
  const edit = (change: DraftEdit, focusKey: string | null): void => {
    const next = editFilterDraft(draft, change);
    setDraft(next);
    setFocus((previous: FocusTarget | null): FocusTarget | null =>
      focusKey === null ? null : { key: focusKey, tick: (previous?.tick ?? 0) + 1 },
    );
    if (problems === null) return;
    const written = writeFilterDraft(next, context);
    setProblems(written.ok ? null : written.problems);
  };

  /** Writes the draft and closes, or marks what still needs something. */
  const apply = (): void => {
    const written = writeFilterDraft(draft, context);
    if (!written.ok) {
      setProblems(written.problems);
      return;
    }
    onApply(written.filter);
    setOpen(false);
  };

  const tree: FilterTreeContext = { draft, fields, labels, problems, focus, onEdit: edit };
  const count = countDraftConditions(applied.root);

  return (
    <>
      <Button type="button" variant="outline" size="sm" data-slot="filter-builder-trigger" onClick={(): void => changeOpen(true)}>
        <ListFilterIcon aria-hidden="true" />
        {labels.trigger(count)}
      </Button>
      <Dialog open={open} onOpenChange={changeOpen}>
        <DialogContent className="sm:max-w-3xl" showCloseButton={false}>
          <DialogHeader>
            <DialogTitle>{labels.title}</DialogTitle>
            <DialogDescription>{labels.description}</DialogDescription>
          </DialogHeader>
          <div className="max-h-[60vh] min-w-0 overflow-y-auto">
            <FilterGroupEditor tree={tree} group={draft.root} depth={1} parentKey={null} />
          </div>
          {problems === null ? null : (
            <p role="alert" className="text-sm text-destructive">
              {labels.needsAttention(problems.size)}
            </p>
          )}
          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              className="sm:me-auto"
              disabled={draft.root.children.length === 0}
              onClick={(): void => edit({ type: "clear" }, draft.root.key)}
            >
              {labels.clear}
            </Button>
            <DialogClose render={<Button type="button" variant="outline" />}>{labels.cancel}</DialogClose>
            <Button type="button" onClick={apply}>
              {labels.apply}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
