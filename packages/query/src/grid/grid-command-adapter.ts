// The data grid's write port over the API (#51, ADR draft "the grid's data-source contract"): `GridCommandPort` from
// `@repo/ui-kit-logic`, where each grid command becomes one or more of this package's changes. A change runs as any
// other does: shown at once by the endpoint's registered optimistic update, taken back if the server refuses, and the
// lists of its resource read again when it settles. The grid gets how the command ended, never rows (CQRS): applied,
// rejected with the rows and cells at fault, or a conflict when someone else changed what it touched (answer 37).
//
// Two kinds of change: `gridChange`, one call per row (`api.todos.update`), whose refusal is an HTTP error; and
// `gridBulkChange`, one call for a whole selection (`api.todoGrid.update`, `api.todoGrid.remove`), which answers with a
// `GridBulkOutcome`: a conflict when the rows are no longer the ones the person confirmed (answer 56).
//
// Only types come from `@repo/ui-kit-logic`, so the built package needs nothing of it at run time.

import type { ApiRefusal, EndpointInput, GridBulkOutcome } from "@repo/contracts";
import type { GridCallOptions, GridCommandBase, GridCommandIssue, GridCommandPort, GridCommandResult } from "@repo/ui-kit-logic";
import { MutationObserver, type QueryClient } from "@tanstack/react-query";

import type { Api } from "../api.js";
import type { ApiClient } from "../client-parts.js";
import type { CommandCalls, CommandEndpoint, CommandResultOptions } from "../commands/command-calls.js";
import { type RequestError, toRequestError } from "../request-error.js";

/** What a change touches in the grid: the row, and the cell when it edits one. */
export interface GridChangeTarget {
  readonly rowId: string;
  readonly columnId?: string;
}

/** How one change failed. */
export interface GridChangeFailure {
  readonly kind: "conflict" | "rejected";
  readonly issues: readonly GridCommandIssue[];
  readonly reason: string;
  /** Why, as the API's code for it, when it gave one. */
  readonly because?: ApiRefusal;
}

/**
 * One change of a command, ready to send. Made by `gridChange` or `gridBulkChange`, which keep the endpoint's types
 * inside. `target` is the row an HTTP refusal is about, or `null` for a change of a whole selection.
 */
export interface GridChange {
  readonly target: GridChangeTarget | null;
  /** Sends the change through the cache and settles when the server has answered: `null` when it was applied. */
  readonly send: (queryClient: QueryClient, toast: boolean) => Promise<GridChangeFailure | null>;
}

/** A change of `calls`'s endpoint with `input`, on `target`, or on no one row (`null`) for a change of many. */
export function gridChange<TEndpoint extends CommandEndpoint>(
  calls: CommandCalls<TEndpoint>,
  input: EndpointInput<TEndpoint>,
  target: GridChangeTarget | null,
): GridChange {
  return {
    target,
    send: async (queryClient: QueryClient, toast: boolean): Promise<null> => {
      await new MutationObserver(queryClient, calls.mutationOptions({ toast })).mutate(input);
      return null;
    },
  };
}

/** The calls of a bulk endpoint, which answers a selection's change with how it ended. */
export interface GridBulkCalls<TInput> {
  mutationOptions(options: { readonly toast: boolean }): CommandResultOptions<GridBulkOutcome, TInput>;
}

/** A change as the grid's ports say it, from a bulk outcome: `null` when applied. */
function fromOutcome(outcome: GridBulkOutcome): GridChangeFailure | null {
  switch (outcome.kind) {
    case "applied":
      return null;
    case "rejected":
      return { kind: "rejected", reason: outcome.reason, issues: outcome.issues };
    case "conflict": {
      const reason = `${outcome.expectedCount} rows were confirmed, but ${outcome.actualCount} match now`;
      return { kind: "conflict", reason, issues: outcome.issues };
    }
  }
}

/** A change of a whole selection through a bulk endpoint: `gridBulkChange(api.todoGrid.update, { body })`. */
export function gridBulkChange<TInput>(calls: GridBulkCalls<TInput>, input: TInput): GridChange {
  return {
    target: null,
    send: async (queryClient: QueryClient, toast: boolean): Promise<GridChangeFailure | null> =>
      fromOutcome(await new MutationObserver(queryClient, calls.mutationOptions({ toast })).mutate(input)),
  };
}

/** How a consumer maps a grid command to its changes; `null` for a command this source cannot carry out. */
export type GridCommandRoute<TCommand> = (api: Api, command: TCommand) => readonly GridChange[] | null;

/** What an app may set on the command adapter. */
export interface GridCommandAdapterOptions {
  /** True also reports a failure in the app's toast; the grid shows each result itself unless set. */
  readonly toast?: boolean;
}

/**
 * The column a field of the input names: `body.title` is `title`, and a dataset change's `body.changes.amount` or an
 * added row's `body.values.amount` is `amount`.
 */
function columnOf(field: string): string {
  return field.replace(/^body\.(?:changes\.|values\.)?/u, "");
}

/** The issues of a refused change: one per field the server named, or one for the row; none for a whole selection. */
function issuesOf(error: RequestError, target: GridChangeTarget | null): GridCommandIssue[] {
  if (target === null) return [];
  const byField = Object.entries(error.fieldErrors).flatMap(([field, messages]): GridCommandIssue[] =>
    messages.map((message): GridCommandIssue => ({ rowId: target.rowId, columnId: columnOf(field), message })),
  );
  return byField.length > 0 ? byField : [{ rowId: target.rowId, columnId: target.columnId ?? null, message: error.message }];
}

/** How one change ended: `null` when it was applied. */
async function sendOne(change: GridChange, queryClient: QueryClient, toast: boolean): Promise<GridChangeFailure | null> {
  try {
    return await change.send(queryClient, toast);
  } catch (thrown) {
    const error = toRequestError(thrown);
    const kind = error.code === "CONFLICT" ? "conflict" : "rejected";
    const { refusal } = error;
    return {
      kind,
      issues: issuesOf(error, change.target),
      reason: error.message,
      ...(refusal === null ? {} : { because: refusal }),
    };
  }
}

/**
 * A grid's write port over the API. The changes of one command are sent together (the package batches the calls of
 * one moment). If any meets a conflict the command is a conflict; else if any is refused it is rejected, with the
 * issues of each; changes that succeeded stay made, and the issues say which rows did not. A command whose signal has
 * already aborted is not sent; once sent, a change is never cancelled halfway, since the server may have made it.
 */
export function createGridCommandAdapter<TCommand extends GridCommandBase<string>>(
  client: Pick<ApiClient, "api" | "queryClient">,
  route: GridCommandRoute<TCommand>,
  options: GridCommandAdapterOptions = {},
): GridCommandPort<TCommand> {
  const { api, queryClient } = client;
  const toast = options.toast ?? false;

  return {
    execute: async (command: TCommand, call: GridCallOptions): Promise<GridCommandResult> => {
      const { commandId } = command;
      if (call.signal?.aborted === true) {
        return { kind: "rejected", commandId, reason: "The command was cancelled", issues: [] };
      }
      const changes = route(api, command);
      if (changes === null) {
        return { kind: "rejected", commandId, reason: `This grid cannot carry out "${command.type}"`, issues: [] };
      }
      const failures = (await Promise.all(changes.map(async (change) => sendOne(change, queryClient, toast)))).filter(
        (failure): failure is GridChangeFailure => failure !== null,
      );
      const conflicts = failures.filter((failure): boolean => failure.kind === "conflict");
      if (conflicts.length > 0) {
        // A 409 names the conflict but not the server's cell values, so `cells` is empty and the grid reads again.
        return { kind: "conflict", commandId, conflicts: conflicts.flatMap((failure) => failure.issues), cells: [] };
      }
      const first = failures.at(0);
      if (first === undefined) return { kind: "applied", commandId };
      const issues = failures.flatMap((failure) => failure.issues);
      const { reason, because } = first;
      return { kind: "rejected", commandId, reason, issues, ...(because === undefined ? {} : { because }) };
    },
  };
}
