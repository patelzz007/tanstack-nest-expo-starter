"use client";
"use no memo";
// The React Compiler leaves this module alone (ADR-0037): TanStack's table changes in place, so a memoised read of it
// would go stale.

// The bulk-action bar (spec §5.8, answer 56, audit D1). It shows while rows are selected: how many, the consumer's
// actions, and "Clear". An action's target is the selection model's plan for the current query, never the loaded
// rows. A command on every matching row, and a destructive one (or one that says `confirm: "always"`) on picked rows,
// first asks the person to confirm the count, in an alert dialog that is portalled out of the table like any overlay.
// While the command runs the bar is busy; its result is shown here, where the person started it: applied is
// announced, clears the selection and reads the rows again; a rejection keeps the selection and says why, for which
// rows, with "Try again" (the same command, so the server can tell a retry); a conflict says the rows changed and
// offers "Reload".

import {
  type GridBulkActionCommand,
  gridCommandNeedsConfirmation,
  type GridCommandResult,
  type GridRecordTarget,
  gridTargetCount,
} from "@repo/ui-kit-logic";
import { AlertDialog, AlertDialogContent, AlertDialogDescription, AlertDialogTitle } from "@repo/ui/components/alert-dialog";
import { Button } from "@repo/ui/components/button";
import { Spinner } from "@repo/ui/components/spinner";
import { columnLabel } from "@repo/ui/internal/data-grid/features/analytics/use-grouped-model";
import {
  type BulkAction,
  bulkActionConfirmOf,
  type BulkActionsConfig,
} from "@repo/ui/internal/data-grid/features/bulk-actions/bulk-actions-config";
import type { GridRuntime, GridView } from "@repo/ui/internal/data-grid/grid-runtime";
import { refusalReason } from "@repo/ui/internal/data-grid/refusals/refusal-reason";
import { cn } from "@repo/ui/lib/utils";
import type { RowData } from "@tanstack/react-table";
import { CircleAlertIcon } from "lucide-react";
import * as React from "react";

import { ENTRANCE_DROP, useEntrance } from "../motion/use-entrance";
import { focusSelectionStart, focusWithinOrLost } from "../selection/focus-selection";

/** Where the bar's last action is. */
type BulkRun =
  | { readonly kind: "idle" }
  | { readonly kind: "confirming"; readonly action: BulkAction; readonly command: GridBulkActionCommand }
  | { readonly kind: "running"; readonly action: BulkAction; readonly command: GridBulkActionCommand }
  | {
      readonly kind: "rejected";
      readonly action: BulkAction;
      readonly command: GridBulkActionCommand;
      readonly message: string;
      readonly rowIds: readonly string[];
    }
  | { readonly kind: "conflict"; readonly action: BulkAction; readonly command: GridBulkActionCommand };

const IDLE: BulkRun = { kind: "idle" };

/** The props of `DataTableBulkBar`. */
export interface DataTableBulkBarProps<TData extends RowData> {
  readonly view: GridView<TData>;
  readonly config: BulkActionsConfig;
}

/** The selected rows' count, the actions on them, and how the last action ended. */
export function DataTableBulkBar<TData extends RowData>({
  view,
  config,
}: DataTableBulkBarProps<TData>): React.JSX.Element | null {
  const { runtime } = view;
  const { labels } = config;
  const [run, setRun] = React.useState<BulkRun>(IDLE);
  const self = React.useRef<HTMLDivElement>(null);
  // A result arrives after the render that sent the command: it acts on the grid as it is then.
  const latest = React.useRef<GridRuntime>(runtime);
  React.useEffect((): void => {
    latest.current = runtime;
  });

  const plan = runtime.selection.plan(runtime.state.rowSelection, {
    filter: runtime.query.filter,
    search: runtime.query.search,
  });
  const target: GridRecordTarget | null = plan?.target ?? (run.kind === "running" ? run.command.target : null);
  if (target === null) {
    // Nothing is selected any more: a problem with an earlier selection is no longer the person's.
    if (run.kind !== "idle") setRun(IDLE);
    return null;
  }
  const running = run.kind === "running";
  const count = gridTargetCount(target);

  /** Says how the command ended, where the person started it. */
  const finish = (action: BulkAction, command: GridBulkActionCommand, result: GridCommandResult): void => {
    const now = latest.current;
    if (result.kind === "applied") {
      const bar = self.current;
      if (bar !== null && focusWithinOrLost(bar)) focusSelectionStart(bar);
      setRun(IDLE);
      now.update("rowSelection", now.selection.clear(), "api");
      now.announce(labels.applied(action.label, gridTargetCount(command.target)));
      now.data.retry();
      return;
    }
    if (result.kind === "conflict") {
      setRun({ kind: "conflict", action, command });
      return;
    }
    const rowIds = [...new Set(result.issues.map((issue): string => issue.rowId))];
    // The server's reason said in the reader's language, a column it names by its header.
    const reason = refusalReason(result, labels.refusals, (field: string): string => {
      const column = view.table.getAllLeafColumns().find((candidate): boolean => candidate.id === field);
      return column === undefined ? field : columnLabel(column);
    });
    setRun({ kind: "rejected", action, command, message: labels.rejected(action.label, reason), rowIds });
  };

  /** Sends the command and waits for its result; a command that cannot be sent is shown like a refusal. */
  const send = async (action: BulkAction, command: GridBulkActionCommand): Promise<void> => {
    setRun({ kind: "running", action, command });
    let result: GridCommandResult;
    try {
      result = await config.port.execute(command, {});
    } catch {
      setRun({ kind: "rejected", action, command, message: labels.failed, rowIds: [] });
      return;
    }
    finish(action, command, result);
  };

  /**
   * Starts an action: after a count confirmation on every matching row, or on picked rows when the action confirms
   * always (a destructive one by default); at once otherwise.
   */
  const start = (action: BulkAction): void => {
    const command: GridBulkActionCommand = {
      type: "row.bulk-action",
      commandId: config.newCommandId(),
      actionId: action.id,
      target,
    };
    if (gridCommandNeedsConfirmation(command) || bulkActionConfirmOf(action) === "always") {
      setRun({ kind: "confirming", action, command });
      return;
    }
    void send(action, command);
  };

  /** Clears the selection, and with it the bar. */
  const clear = (): void => {
    focusSelectionStart(self.current);
    setRun(IDLE);
    runtime.update("rowSelection", runtime.selection.clear(), "user");
    runtime.announce(labels.cleared);
  };

  const confirming = run.kind === "confirming" ? run : null;

  return (
    <BulkBarFrame
      ref={self}
      role="group"
      aria-label={labels.bar}
      aria-busy={running || undefined}
      data-slot="data-table-bulk-bar"
      className="flex flex-col gap-2 rounded-lg border bg-(--data-table-surface) px-3 py-2"
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-medium tabular-nums">{labels.selected(count, target.kind === "all-matching")}</span>
        {config.actions.map((action: BulkAction): React.JSX.Element => (
          <Button
            key={action.id}
            size="xs"
            variant={action.destructive === true ? "destructive" : "outline"}
            focusableWhenDisabled
            disabled={running || !(action.enabled?.(target) ?? true)}
            onClick={(): void => start(action)}
          >
            <span aria-hidden="true" className="inline-flex empty:hidden">
              {action.icon}
            </span>
            {action.label}
          </Button>
        ))}
        {run.kind === "running" ? (
          <span role="status" className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
            <Spinner aria-hidden size="sm" />
            {labels.running(run.action.label)}
          </span>
        ) : null}
        <Button variant="ghost" size="xs" className="ms-auto" focusableWhenDisabled disabled={running} onClick={clear}>
          {labels.clear}
        </Button>
      </div>
      {run.kind === "rejected" ? (
        <div role="alert" className="flex flex-wrap items-center gap-2 text-sm text-destructive">
          <CircleAlertIcon aria-hidden="true" className="size-4 shrink-0" />
          <span>{run.message}</span>
          {run.rowIds.length === 0 ? null : <span>{labels.issueRows(run.rowIds)}</span>}
          <Button variant="outline" size="xs" onClick={(): void => void send(run.action, run.command)}>
            {labels.retry}
          </Button>
        </div>
      ) : null}
      {run.kind === "conflict" ? (
        <div role="alert" className="flex flex-wrap items-center gap-2 text-sm">
          <CircleAlertIcon aria-hidden="true" className="size-4 shrink-0 text-warning" />
          <span>{labels.conflict(run.action.label)}</span>
          <Button
            variant="outline"
            size="xs"
            onClick={(): void => {
              setRun(IDLE);
              runtime.data.retry();
            }}
          >
            {labels.reload}
          </Button>
        </div>
      ) : null}
      <AlertDialog open={confirming !== null} onOpenChange={(): void => setRun(IDLE)}>
        {confirming === null ? null : (
          <AlertDialogContent
            severity={confirming.action.destructive === true ? "critical" : "info"}
            labels={{ confirm: labels.confirm(confirming.action.label), cancel: labels.cancel }}
            onConfirm={(): void => void send(confirming.action, confirming.command)}
          >
            <AlertDialogTitle>
              {labels.confirmTitle(confirming.action.label, gridTargetCount(confirming.command.target))}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {gridCommandNeedsConfirmation(confirming.command) ? labels.confirmDescription : labels.confirmPickedDescription}
            </AlertDialogDescription>
          </AlertDialogContent>
        )}
      </AlertDialog>
    </BulkBarFrame>
  );
}

/** The bar's frame, mounted each time a selection begins, so the bar fades in as it appears. */
const BulkBarFrame = React.forwardRef<HTMLDivElement, React.ComponentProps<"div">>(function BulkBarFrame(
  { className, ...props },
  ref,
): React.JSX.Element {
  const entrance = useEntrance(ENTRANCE_DROP);
  return <div ref={ref} className={cn(className, entrance)} {...props} />;
});
