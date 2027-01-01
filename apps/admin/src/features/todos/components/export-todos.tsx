import type { Todo } from "@repo/contracts";
import { type CsvWriteCell, writeCsv } from "@repo/ui-kit-logic";
import { Button } from "@repo/ui/components/button";
import { toastMessage } from "@repo/ui/components/toast";
import { FileDown } from "lucide-react";
import type { JSX } from "react";

import { type ExportFailure, useExportTodos } from "../application/export-todos";
import { toOrder, type TodosSearch } from "../models/todos-search";

// TODO(#51 wiring): exporting() — the grid's export feature, with its own sink, replaces this button once it is wired.

/** The names of the columns, in their order: the file's first line. */
const HEADER: readonly CsvWriteCell[] = ["title", "status", "locked", "added", "changed", "id"];

/** How long the file's address outlives the click, so the browser can start the download. */
export const DOWNLOAD_RELEASE_DELAY_MS = 1000;

/**
 * A todo as a person reads it in a spreadsheet. The moments are in UTC, so that the file means the same everywhere. The
 * writer guards every text cell against a spreadsheet formula.
 */
function toLine({ id, title, done, locked, createdAt, updatedAt }: Todo): readonly CsvWriteCell[] {
  return [
    title,
    done ? "Done" : "To do",
    locked ? "Yes" : "No",
    new Date(createdAt).toISOString(),
    new Date(updatedAt).toISOString(),
    id,
  ];
}

/**
 * Saves text as a file: a Blob, its address and a hidden link, the address let go once the browser has it. The grid's
 * browser download adapter does the same, but it is not public yet (see the TODO above).
 */
function download(text: string, name: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.hidden = true;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout((): void => URL.revokeObjectURL(url), DOWNLOAD_RELEASE_DELAY_MS);
}

/** Downloads the todos as a CSV file, one line each, after a line with the names of the columns. */
function saveTodos(todos: readonly Todo[]): void {
  download(writeCsv({ header: HEADER, rows: todos.map(toLine) }), "todos.csv");
}

/** Says in a toast that the todos were not exported, and why. */
function toastExportFailure(failure: ExportFailure): void {
  const description = failure.kind === "unread" ? failure.reason : "The file could not be made";
  toastMessage.error({ title: "The todos were not exported", description });
}

interface ExportTodosProps {
  /** The search, filter and order in the address. The page and its size do not matter: the file has all pages. */
  readonly search: TodosSearch;
  /** How many todos match, as far as is known. */
  readonly total: number;
}

/** Downloads every todo that matches the search and the filter as a CSV file, in the order of the table. */
export function ExportTodos({ search, total }: ExportTodosProps): JSX.Element {
  const { text, done } = search;
  const { start, isPending } = useExportTodos({ filters: { text, done }, ...toOrder(search) }, saveTodos, toastExportFailure);

  return (
    <Button variant="outline" size="sm" loading={isPending} disabled={total === 0} onClick={start}>
      <FileDown aria-hidden="true" />
      Export {total} as CSV
    </Button>
  );
}
