// The todos grid's ports (#51): where its pages, its counts, its file of every matching todo and its bulk changes come
// from. Each goes through `@repo/query`'s grid adapters, so the grid gets the package's cache, cancellation and retry,
// and the app never touches TanStack Query. The grid's query is the API's, so it goes out as the grid says it.
//
// The grid watches its page in the cache: the server renders what the route prefetched, and the page is read again
// whenever it is out of date, after a change of our own (the client links the todos and the grid) and when the live
// stream says that others changed a todo.

import type { GridQuery, Todo } from "@repo/contracts";
import {
  type ApiClient,
  createGridCommandAdapter,
  createGridFacetAdapter,
  createGridQueryAdapter,
  gridBulkChange,
  type GridBulkActionCommand,
  type GridChange,
  gridEndpointSource,
  type GridQueryPort,
  type ServerExportRequest,
  type ServerExportResponse,
  useApiClient,
} from "@repo/query";
import { useMemo } from "react";

import { toSelectionScope } from "./todo-grid-query";

/** What the grid asks of a server export. */
export type TodoExportRequest = Pick<ServerExportRequest<GridQuery>, "query" | "columnIds" | "fileName" | "signal">;

/** A file the API made, for the grid to save. */
export type TodoExportFile = Extract<ServerExportResponse<Todo>, { readonly kind: "file" }>;

/** The bulk actions the API carries out, by the id the table's bar sends. */
export const TODO_BULK_ACTIONS = { done: "done", notDone: "not-done", remove: "remove" };

/** The headings of the columns in an exported file, by field. A column the API cannot export is left out. */
const EXPORT_HEADERS: ReadonlyMap<string, string> = new Map([
  ["title", "Title"],
  ["done", "Done"],
  ["createdAt", "Added"],
  ["updatedAt", "Last changed"],
]);

/** What the grid gets from here. */
export interface TodoGridPorts {
  /** Peeks at the cached page (so the server renders it) and watches it (so a refetch shows by itself). */
  readonly source: GridQueryPort<Todo>;
  readonly facets: ReturnType<typeof createGridFacetAdapter>;
  readonly commands: ReturnType<typeof createGridCommandAdapter<GridBulkActionCommand>>;
  readonly serverExport: (request: TodoExportRequest) => Promise<TodoExportFile>;
}

/** The pages of the todos, one query at a time. */
function sourceOf(client: ApiClient): TodoGridPorts["source"] {
  return createGridQueryAdapter(
    client,
    gridEndpointSource((api) => api.todoGrid.page),
  );
}

/** The counts of the status filter. */
function facetsOf(client: ApiClient): TodoGridPorts["facets"] {
  return createGridFacetAdapter(client, (api) => api.todoGrid.facets);
}

/** The bulk changes: marking the selected todos done or not done, and deleting them. */
function commandsOf(client: ApiClient): TodoGridPorts["commands"] {
  return createGridCommandAdapter<GridBulkActionCommand>(client, (api, command): readonly GridChange[] | null => {
    const selection = toSelectionScope(command.target);
    switch (command.actionId) {
      case TODO_BULK_ACTIONS.done:
        return [gridBulkChange(api.todoGrid.update, { body: { selection, changes: { done: true } } })];
      case TODO_BULK_ACTIONS.notDone:
        return [gridBulkChange(api.todoGrid.update, { body: { selection, changes: { done: false } } })];
      case TODO_BULK_ACTIONS.remove:
        return [gridBulkChange(api.todoGrid.remove, { body: { selection } })];
      default:
        return null;
    }
  });
}

/** The file of every todo the grid's query matches, made by the API: CSV, with the columns the grid may export. */
function serverExportOf(client: ApiClient): TodoGridPorts["serverExport"] {
  return async (request: TodoExportRequest): Promise<TodoExportFile> => {
    const { sorting, filter, search } = request.query;
    const columns = request.columnIds.flatMap((field: string): { field: string; header: string }[] => {
      const header = EXPORT_HEADERS.get(field);
      return header === undefined ? [] : [{ field, header }];
    });
    const { timeZone } = new Intl.DateTimeFormat().resolvedOptions();
    const file = await client.api.todoGrid.export.call(
      { body: { sorting, filter, search, columns, timeZone } },
      request.signal === undefined ? {} : { signal: request.signal },
    );
    return {
      kind: "file",
      file: { name: `${request.fileName}.csv`, mediaType: file.mediaType, bytes: new TextEncoder().encode(file.text) },
    };
  };
}

/** The ports of the todos grid, the same for as long as the client is. */
export function useTodoGridPorts(): TodoGridPorts {
  const client = useApiClient();
  return useMemo(
    (): TodoGridPorts => ({
      source: sourceOf(client),
      facets: facetsOf(client),
      commands: commandsOf(client),
      serverExport: serverExportOf(client),
    }),
    [client],
  );
}
