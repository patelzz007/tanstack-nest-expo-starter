// The file of every todo that matches the table, made by the API (`todoGrid.export`) and handed to the grid's export
// feature, which saves it and says when it could not. It goes through `@repo/query`'s client, so the call has the
// package's cancellation and errors, and the app never touches TanStack Query. The screen says how its filter reads in
// the API's terms.

import type { GridFilterGroup, GridQuery, Todo } from "@repo/contracts";
import { type ApiClient, type ServerExportRequest, type ServerExportResponse, useApiClient } from "@repo/query";
import { useMemo } from "react";

/** What the grid asks of a server export. */
export type TodoExportRequest = Pick<ServerExportRequest<GridQuery>, "query" | "columnIds" | "fileName" | "signal">;

/** A file the API made, for the grid to save. */
export type TodoExportFile = Extract<ServerExportResponse<Todo>, { readonly kind: "file" }>;

/** Makes the file of every todo a request matches. */
export type TodoServerExport = (request: TodoExportRequest) => Promise<TodoExportFile>;

/** The table's filter as the API reads it. */
export type ApiFilterOf = (filter: GridFilterGroup | null) => GridFilterGroup | null;

/** The headings of the columns in the file, by field, as the table names them. A column the API cannot export is left out. */
const EXPORT_HEADERS: ReadonlyMap<string, string> = new Map([
  ["title", "Title"],
  ["done", "Status"],
  ["createdAt", "Added"],
  ["updatedAt", "Last changed"],
]);

/** The file of every todo the table's query matches, with the columns the grid may export, in the viewer's zone. */
function serverExportOf(client: ApiClient, apiFilterOf: ApiFilterOf): TodoServerExport {
  return async (request: TodoExportRequest): Promise<TodoExportFile> => {
    const { sorting, filter, search } = request.query;
    const columns = request.columnIds.flatMap((field: string): { field: string; header: string }[] => {
      const header = EXPORT_HEADERS.get(field);
      return header === undefined ? [] : [{ field, header }];
    });
    const { timeZone } = new Intl.DateTimeFormat().resolvedOptions();
    const file = await client.api.todoGrid.export.call(
      { body: { sorting, filter: apiFilterOf(filter), search, columns, timeZone } },
      request.signal === undefined ? {} : { signal: request.signal },
    );
    return {
      kind: "file",
      file: { name: `${request.fileName}.csv`, mediaType: file.mediaType, bytes: new TextEncoder().encode(file.text) },
    };
  };
}

/** The todos' server export, the same for as long as the client and `apiFilterOf` are: keep it at module scope. */
export function useTodoServerExport(apiFilterOf: ApiFilterOf): TodoServerExport {
  const client = useApiClient();
  return useMemo((): TodoServerExport => serverExportOf(client, apiFilterOf), [client, apiFilterOf]);
}
