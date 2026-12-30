// The query behind an export: every todo that matches, read past the cache. How a failure is told is the screen's.
import type { Todo } from "@repo/contracts";
import { RequestError, useApiClient, useTask } from "@repo/query";

import { fetchMatchingTodos, type MatchingTodosRequest } from "./admin-queries";

/** Why an export did not happen: a request failed, with its reason, or the file could not be made of what was read. */
export type ExportFailure = { readonly kind: "unread"; readonly reason: string } | { readonly kind: "unmade" };

/** Tells the person that the todos were not exported. A screen supplies it. */
export type ReportExportFailure = (failure: ExportFailure) => void;

/** An export, ready for a button. */
export interface ExportTodosHandle {
  /** Starts reading. It never throws: a failure goes to `onFailed`. */
  readonly start: () => void;
  readonly isPending: boolean;
}

/** Reads every todo that matches `request` and gives them to `onRead`, in the order of the table. */
export function useExportTodos(
  request: MatchingTodosRequest,
  onRead: (todos: Todo[]) => void,
  onFailed: ReportExportFailure,
): ExportTodosHandle {
  const { api } = useApiClient();

  return useTask({
    run: async (): Promise<Todo[]> => fetchMatchingTodos(api, request),
    onSuccess: onRead,
    onError: (error): void =>
      onFailed(error instanceof RequestError ? { kind: "unread", reason: error.message } : { kind: "unmade" }),
  });
}
