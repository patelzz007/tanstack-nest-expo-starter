// How an account screen tells the person what a command did. A success is a toast, because the screen may close or
// change; an ended session is a toast too, while the account guard sends the person to sign in; an error the person
// can fix goes back to the form, beside its field, or is a toast when the command has no form.
import { useCallback } from "react";

import { useToast } from "../../../providers/toast";
import type { AccountResult } from "../application/account-commands";
import type { SubmitError } from "../forms/form-feedback";

/** What to do with each kind of result. */
export interface ResultHandlers<TValue> {
  readonly onDone?: (value: TValue) => void;
  /** Without it, the error is a toast. */
  readonly onError?: (error: SubmitError) => void;
}

/** Tells the person about a result and hands it to the screen. */
export type ReportResult = <TValue>(result: AccountResult<TValue>, handlers: ResultHandlers<TValue>) => void;

/** The screen's way to report results. The function stays the same between renders. */
export function useAccountResult(): ReportResult {
  const toast = useToast();

  return useCallback(
    <TValue>(result: AccountResult<TValue>, { onDone, onError }: ResultHandlers<TValue>): void => {
      switch (result.kind) {
        case "done":
          toast.success(result.message);
          onDone?.(result.value);
          return;
        case "signedOut":
          toast.info(result.message);
          return;
        case "error":
          if (onError === undefined) toast.error(result.message);
          else
            onError(result.field === undefined ? { message: result.message } : { message: result.message, field: result.field });
          return;
      }
    },
    [toast],
  );
}
