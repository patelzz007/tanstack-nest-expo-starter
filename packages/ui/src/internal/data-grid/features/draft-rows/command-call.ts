// Sending one record command and reading how it ended, for the draft rows and the row commands. A handler that throws
// or a network that fails is not a result the handler gave, so it comes back as `null`: the grid says the command did
// not go through and keeps what the person did, so they can try again.

import type { GridCommandBase, GridCommandPort, GridCommandResult } from "@repo/ui-kit-logic";

import { refusalReason, type RefusalsLabels } from "../../refusals/refusal-reason";

/** Sends `command` to `port`: its result, or `null` when the call itself failed. */
export async function executeGridCommand<TCommand extends GridCommandBase<string>>(
  port: GridCommandPort<TCommand>,
  command: TCommand,
): Promise<GridCommandResult | null> {
  return port.execute(command, {}).catch((): null => null);
}

/** The copy that says why a command did not apply. */
export interface GridCommandFailureLabels {
  readonly rejected: (reason: string) => string;
  readonly refusals: RefusalsLabels;
  readonly conflict: string;
  readonly unavailable: string;
}

/** Why a command did not apply, in words, or `null` when it applied. */
export function gridCommandFailure(result: GridCommandResult | null, labels: GridCommandFailureLabels): string | null {
  if (result === null) return labels.unavailable;
  switch (result.kind) {
    case "applied":
      return null;
    case "rejected":
      return labels.rejected(refusalReason(result, labels.refusals));
    case "conflict":
      return labels.conflict;
  }
}
