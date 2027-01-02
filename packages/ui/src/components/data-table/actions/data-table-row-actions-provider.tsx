"use client";
"use no memo";
// The React Compiler leaves this module alone (ADR-0037): TanStack's table changes in place, so a memoised read of it
// would go stale.

// Runs the row actions of one grid (spec §5.8). It wraps the table, so the menus in the rows and the rows' context
// menus share it. An action with `onSelect` runs in the browser; any other goes to the port as a
// `GridRowActionCommand`. While a row's command runs its menu button is busy. Applied is announced and the rows are
// read again; a refusal, a conflict or a command that could not be sent is shown above the table, where it stays
// until the person tries again, reloads or dismisses it. Focus then goes back to that row's menu button.

import type { GridCommandPort, GridCommandResult, GridRowActionCommand } from "@repo/ui-kit-logic";
import { Button } from "@repo/ui/components/button";
import type { RowAction, RowActionsConfig } from "@repo/ui/internal/data-grid/features/row-actions/row-actions-config";
import type { GridRuntime, GridView } from "@repo/ui/internal/data-grid/grid-runtime";
import type { GridTableFeatures } from "@repo/ui/internal/data-grid/grid-types";
import { refusalReason } from "@repo/ui/internal/data-grid/refusals/refusal-reason";
import type { Row, RowData } from "@tanstack/react-table";
import { CircleAlertIcon } from "lucide-react";
import * as React from "react";

/** What the rows' menus ask of the grid's row actions. */
export interface RowActionRunner {
  /** Whether a command for this row is on its way. */
  isRunning(rowId: string): boolean;
  /** Runs `action` on `row`. */
  run<TData extends RowData>(action: RowAction, row: Row<GridTableFeatures, TData>): void;
}

const RowActionsContext = React.createContext<RowActionRunner | null>(null);

/** The row actions of the grid this menu is in. A menu outside one is a programming error, so it throws. */
export function useRowActionRunner(): RowActionRunner {
  const runner = React.use(RowActionsContext);
  if (runner === null) throw new Error("A row actions menu was rendered outside a DataTable with rowActions().");
  return runner;
}

/** A row action that did not apply, kept until the person acts on it. */
interface RowActionProblem {
  readonly kind: "rejected" | "conflict";
  readonly message: string;
  readonly port: GridCommandPort<GridRowActionCommand>;
  readonly action: RowAction;
  readonly command: GridRowActionCommand;
  readonly rowLabel: string;
}

const NO_ROWS: ReadonlySet<string> = new Set();

/** `rows` with `rowId` added or removed. */
function withRow(rows: ReadonlySet<string>, rowId: string, running: boolean): ReadonlySet<string> {
  const next = new Set(rows);
  if (running) next.add(rowId);
  else next.delete(rowId);
  return next;
}

/** Focuses the menu button of the row `rowId` in the grid that holds `from`. */
function focusRowMenu(from: Element | null, rowId: string): void {
  from
    ?.closest('[data-slot="data-table-root"]')
    ?.querySelectorAll<HTMLElement>('[data-slot="data-table-row-actions"]')
    .forEach((button: HTMLElement): void => {
      if (button.closest("tr")?.getAttribute("data-row-id") === rowId) button.focus();
    });
}

/** The props of `DataTableRowActionsProvider`. */
export interface DataTableRowActionsProviderProps<TData extends RowData> {
  readonly view: GridView<TData>;
  readonly config: RowActionsConfig;
  readonly children: React.ReactNode;
}

/** Wraps the table with the runner of its row actions, and shows the last action that did not apply. */
export function DataTableRowActionsProvider<TData extends RowData>({
  view,
  config,
  children,
}: DataTableRowActionsProviderProps<TData>): React.JSX.Element {
  const { labels } = config;
  const [running, setRunning] = React.useState<ReadonlySet<string>>(NO_ROWS);
  const [problem, setProblem] = React.useState<RowActionProblem | null>(null);
  const self = React.useRef<HTMLDivElement>(null);
  // A result arrives after the render that sent the command: it acts on the grid as it is then.
  const latest = React.useRef<GridRuntime>(view.runtime);
  React.useEffect((): void => {
    latest.current = view.runtime;
  });

  /** Sends the command and says how it ended. */
  const send = async (
    port: GridCommandPort<GridRowActionCommand>,
    action: RowAction,
    command: GridRowActionCommand,
    rowLabel: string,
  ): Promise<void> => {
    setProblem(null);
    setRunning((rows) => withRow(rows, command.rowId, true));
    let result: GridCommandResult | null;
    try {
      result = await port.execute(command, {});
    } catch {
      result = null;
    }
    setRunning((rows) => withRow(rows, command.rowId, false));
    const problemOf = (kind: RowActionProblem["kind"], message: string): RowActionProblem => ({
      kind,
      message,
      port,
      action,
      command,
      rowLabel,
    });
    if (result === null) {
      setProblem(problemOf("rejected", labels.failed(action.label, rowLabel)));
      return;
    }
    if (result.kind === "applied") {
      const now = latest.current;
      now.announce(labels.applied(action.label, rowLabel));
      now.data.retry();
      return;
    }
    setProblem(
      result.kind === "conflict"
        ? problemOf("conflict", labels.conflict(action.label, rowLabel))
        : problemOf("rejected", labels.rejected(action.label, rowLabel, refusalReason(result, labels.refusals))),
    );
  };

  const runner: RowActionRunner = {
    isRunning: (rowId: string): boolean => running.has(rowId),
    run: <TRow extends RowData>(action: RowAction, row: Row<GridTableFeatures, TRow>): void => {
      if (action.onSelect !== undefined) {
        action.onSelect(row);
        return;
      }
      if (config.port === null) return;
      const command: GridRowActionCommand = {
        type: "row.action",
        commandId: config.newCommandId(),
        actionId: action.id,
        rowId: row.id,
      };
      void send(config.port, action, command, config.rowLabel(row));
    },
  };

  /** Puts the problem away and focus back on its row's menu button. */
  const settle = (current: RowActionProblem): void => {
    focusRowMenu(self.current, current.command.rowId);
    setProblem(null);
  };

  return (
    <RowActionsContext value={runner}>
      {problem === null ? null : (
        <div
          ref={self}
          role="alert"
          data-slot="data-table-row-action-problem"
          className="flex flex-wrap items-center gap-2 rounded-md border px-3 py-2 text-sm"
        >
          <CircleAlertIcon
            aria-hidden="true"
            className={problem.kind === "conflict" ? "size-4 shrink-0 text-warning" : "size-4 shrink-0 text-destructive"}
          />
          <span className="flex-1">{problem.message}</span>
          {problem.kind === "conflict" ? (
            <Button
              variant="outline"
              size="xs"
              onClick={(): void => {
                settle(problem);
                view.runtime.data.retry();
              }}
            >
              {labels.reload}
            </Button>
          ) : (
            <Button
              variant="outline"
              size="xs"
              onClick={(): void => {
                settle(problem);
                void send(problem.port, problem.action, problem.command, problem.rowLabel);
              }}
            >
              {labels.retry}
            </Button>
          )}
          <Button variant="ghost" size="xs" onClick={(): void => settle(problem)}>
            {labels.dismiss}
          </Button>
        </div>
      )}
      {children}
    </RowActionsContext>
  );
}
