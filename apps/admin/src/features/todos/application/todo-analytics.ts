// The todos' analytics ports (#51, round 2): the API groups and counts the todos (`todoGrid.analytics`), and the grid
// draws its answer; a status changes for a whole selection in one call (`todoGrid.update`), for every todo a ticked
// group matches, loaded or not. Screens take the ports from here and never from `@repo/query` itself.

import type { GridSelectionScope, Todo } from "@repo/contracts";
import {
  createGridAnalyticsAdapter,
  createGridCommandAdapter,
  gridBulkChange,
  type GridAnalyticsPort,
  type GridBulkActionCommand,
  type GridChange,
  type GridRecordTarget,
  useApiClient,
} from "@repo/query";
import { useMemo } from "react";

/** The status changes a selection can take, by the id the bulk bar sends. */
export const TODO_STATUS_ACTIONS = { done: "done", toDo: "to-do" };

/** The todos a bulk action is for, as the API's selection scope. */
export function selectionScopeOf(target: GridRecordTarget): GridSelectionScope {
  if (target.kind === "rows") return { kind: "explicit", ids: [...target.rowIds] };
  return {
    kind: "all-matching",
    match: { filter: target.filter, search: target.search },
    excluded: [...target.excludedRowIds],
    expectedCount: target.count ?? 0,
  };
}

/** What the grouped view of the todos reads and changes through. */
export interface TodoAnalyticsPorts {
  readonly source: GridAnalyticsPort<Todo>;
  readonly commands: ReturnType<typeof createGridCommandAdapter<GridBulkActionCommand>>;
}

/** The ports of the todos by status, the same for the client's life. */
export function useTodoAnalyticsPorts(): TodoAnalyticsPorts {
  const client = useApiClient();
  return useMemo(
    (): TodoAnalyticsPorts => ({
      source: createGridAnalyticsAdapter(client, (api) => api.todoGrid.analytics),
      commands: createGridCommandAdapter<GridBulkActionCommand>(client, (api, command): readonly GridChange[] | null => {
        const selection = selectionScopeOf(command.target);
        switch (command.actionId) {
          case TODO_STATUS_ACTIONS.done:
            return [gridBulkChange(api.todoGrid.update, { body: { selection, changes: { done: true } } })];
          case TODO_STATUS_ACTIONS.toDo:
            return [gridBulkChange(api.todoGrid.update, { body: { selection, changes: { done: false } } })];
          default:
            return null;
        }
      }),
    }),
    [client],
  );
}
