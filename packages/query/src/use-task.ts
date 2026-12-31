import { useMutation } from "@tanstack/react-query";

import { useApiClient } from "./client-context.js";

export interface TaskOptions<TResult> {
  readonly run: () => Promise<TResult>;
  readonly onSuccess: (result: TResult) => void;
  /** Receives a `RequestError` when a call failed, and any other error of `run` or `onSuccess`. */
  readonly onError: (error: Error) => void;
}

export interface Task {
  /** Starts the work. It never throws. */
  readonly start: () => void;
  readonly isPending: boolean;
}

/**
 * Runs work that a button starts and that is not one change, such as an export that reads many pages. It starts at once
 * also while offline, so that it fails then instead of beginning whenever there is a connection again.
 */
export function useTask<TResult>({ run, onSuccess, onError }: TaskOptions<TResult>): Task {
  const { queryClient } = useApiClient();
  const { mutate, isPending } = useMutation(
    {
      // Nothing is saved, so the client's message about a change that was not does not fit.
      meta: { toast: false },
      networkMode: "always",
      mutationFn: run,
      onSuccess: (result): void => onSuccess(result),
      onError: (error): void => onError(error),
    },
    queryClient,
  );

  return { start: (): void => mutate(), isPending };
}
