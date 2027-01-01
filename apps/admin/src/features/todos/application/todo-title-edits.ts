// The todos table's title edits (#51): a title typed into its cell is a `cell.edit` command, carried to the API as a
// change of that todo (`PATCH /todos/:id` with the new title) through `@repo/query`'s grid command adapter. The change
// shows at once through the registered optimistic update, is taken back if the server refuses it, and a refusal or a
// conflict (someone else changed the todo) comes back to the cell with its reason. The app never touches TanStack Query.

import { ReplaceTodoSchema } from "@repo/contracts";
import {
  type ApiClient,
  createGridCommandAdapter,
  type GridCellEditCommand,
  type GridChange,
  gridChange,
  type GridCommandPort,
  useApiClient,
} from "@repo/query";
import { useMemo } from "react";

/** The one column the table edits: the title. */
export const TODO_TITLE_COLUMN = "title";

/**
 * The title edits of `client`: a title's edit becomes its todo's change, with the title as the contract reads it (spaces
 * around it do not count). Anything else, and a title the contract refuses, is not carried out.
 */
export function titleEditsOf(client: Pick<ApiClient, "api" | "queryClient">): GridCommandPort<GridCellEditCommand> {
  return createGridCommandAdapter<GridCellEditCommand>(client, (api, command): readonly GridChange[] | null => {
    const title = ReplaceTodoSchema.shape.title.safeParse(command.value);
    if (command.columnId !== TODO_TITLE_COLUMN || !title.success) return null;
    const target = { rowId: command.rowId, columnId: TODO_TITLE_COLUMN };
    return [gridChange(api.todos.update, { params: { id: command.rowId }, body: { title: title.data } }, target)];
  });
}

/** The title edits, the same for as long as the client is. */
export function useTodoTitleEdits(): GridCommandPort<GridCellEditCommand> {
  const client = useApiClient();
  return useMemo((): GridCommandPort<GridCellEditCommand> => titleEditsOf(client), [client]);
}
