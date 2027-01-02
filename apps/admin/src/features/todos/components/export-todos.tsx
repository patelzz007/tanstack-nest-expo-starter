// The todos table's export: the grid's Export feature, as CSV. Its dialog counts the rows before anything is written:
// this page or the selected todos are written by the grid, and every todo that matches is made by the API through the
// server export, in the order of the table. The file is saved through the grid's browser download, and a failure is
// said in the dialog, with Try again.

import { type DataTableFeature, exporting } from "@repo/ui/components/data-table";

import type { TodoServerExport } from "../application/export-todos";

/** The name of the file, before its extension. */
export const EXPORT_FILE_NAME = "todos";

/** The Export feature of the todos table, over the API's export of every matching todo. */
export function createTodoExport(serverExport: TodoServerExport): DataTableFeature {
  return exporting({ formats: ["csv"], serverExport, title: EXPORT_FILE_NAME });
}
