// The query behind an export: every todo that matches, read past the cache, with its failure reported here.
import type { Todo } from "@repo/contracts";
import { RequestError, useApiClient, useTask } from "@repo/query";
import { toastMessage } from "@repo/ui/components/toast";

import { fetchMatchingTodos, type MatchingTodosRequest } from "./admin-queries";

/** An export, ready for a button. */
export interface ExportTodosHandle {
  /** Starts reading. It never throws: a failure is reported. */
  readonly start: () => void;
  readonly isPending: boolean;
}

/** Reads every todo that matches `request` and gives them to `onRead`, in the order of the table. */
export function useExportTodos(request: MatchingTodosRequest, onRead: (todos: Todo[]) => void): ExportTodosHandle {
  const { api } = useApiClient();

  return useTask({
    run: async (): Promise<Todo[]> => fetchMatchingTodos(api, request),
    onSuccess: onRead,
    onError: (error): void => {
      const description = error instanceof RequestError ? error.message : "The file could not be made";
      toastMessage.error({ title: "The todos were not exported", description });
    },
  });
}
