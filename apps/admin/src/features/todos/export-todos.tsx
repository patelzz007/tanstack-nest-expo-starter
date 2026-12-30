import type { Todo } from "@repo/contracts";
import { RequestError, useApi } from "@repo/query";
import { Button } from "@repo/ui/components/button";
import { toastMessage } from "@repo/ui/components/toast";
import { exportToCSV } from "@repo/ui/lib/table/export";
import { useMutation } from "@tanstack/react-query";
import { FileDown } from "lucide-react";
import type { JSX } from "react";

import { fetchMatchingTodos } from "./model/admin-queries";
import { toOrder, type TodosSearch } from "./todos-search";

/** One line of the file. Its keys are the names of the columns. */
interface ExportedTodo {
  readonly id: string;
  readonly title: string;
  readonly status: string;
  readonly locked: string;
  readonly added: string;
  readonly changed: string;
}

/** The columns, in their order. */
const COLUMNS: { readonly id: keyof ExportedTodo }[] = [
  { id: "title" },
  { id: "status" },
  { id: "locked" },
  { id: "added" },
  { id: "changed" },
  { id: "id" },
];

/** A todo as a person reads it in a spreadsheet. The moments are in UTC, so that the file means the same everywhere. */
function toLine({ id, title, done, locked, createdAt, updatedAt }: Todo): ExportedTodo {
  return {
    id,
    title,
    status: done ? "Done" : "To do",
    locked: locked ? "Yes" : "No",
    added: new Date(createdAt).toISOString(),
    changed: new Date(updatedAt).toISOString(),
  };
}

interface ExportTodosProps {
  /** The search, filter and order in the address. The page and its size do not matter: the file has all pages. */
  readonly search: TodosSearch;
  /** How many todos match, as far as is known. */
  readonly total: number;
}

/** Downloads every todo that matches the search and the filter as a CSV file, in the order of the table. */
export function ExportTodos({ search, total }: ExportTodosProps): JSX.Element {
  const api = useApi();
  const { mutate, isPending } = useMutation({
    // Nothing is saved, so the message about a change that was not does not fit. `onError` has its own.
    meta: { toast: false },
    // Without a connection it fails at once, instead of starting a download whenever there is one again.
    networkMode: "always",
    mutationFn: async (): Promise<Todo[]> => {
      const { text, done } = search;
      return fetchMatchingTodos(api, { filters: { text, done }, ...toOrder(search) });
    },
    onSuccess: (todos): void => exportToCSV(todos.map(toLine), COLUMNS, "todos.csv"),
    onError: (error): void => {
      const description = error instanceof RequestError ? error.message : "The file could not be made";
      toastMessage.error({ title: "The todos were not exported", description });
    },
  });

  return (
    <Button variant="outline" size="sm" loading={isPending} disabled={total === 0} onClick={(): void => mutate()}>
      <FileDown aria-hidden="true" />
      Export {total} as CSV
    </Button>
  );
}
