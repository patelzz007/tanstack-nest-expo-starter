// One cell's edit session (spec §5.7 "Editing"): a draft, then commit or cancel, with synchronous and asynchronous
// validation as data, and the save that follows. A pure state machine: each step returns the next session and, where
// something must happen outside (an async check, a save), an effect that says what. A failed save keeps the draft, so
// the person can try again; only an explicit cancel lets it go.

import type { GridCellValue } from "./record-model";

/** The cell an edit is on. */
export interface GridEditCell {
  readonly rowId: string;
  readonly columnId: string;
}

/** What the editor holds while it is open: the text it opened with and the text typed so far. */
interface GridEditText {
  readonly cell: GridEditCell;
  readonly initial: string;
  readonly draft: string;
}

/** The session: nothing open, typing, refused by a check, being checked, being saved, or a save that failed. */
export type GridEditSession =
  | { readonly status: "idle" }
  | (GridEditText & { readonly status: "editing" })
  | (GridEditText & { readonly status: "invalid"; readonly message: string })
  | (GridEditText & { readonly status: "validating"; readonly transactionId: string })
  | (GridEditText & { readonly status: "saving"; readonly transactionId: string; readonly value: GridCellValue })
  | (GridEditText & { readonly status: "failed"; readonly message: string });

/** What the column's synchronous check says about a draft: its value, a refusal, or that only the server can tell. */
export type GridEditCheck =
  | { readonly kind: "valid"; readonly value: GridCellValue }
  | { readonly kind: "invalid"; readonly message: string }
  | { readonly kind: "async" };

/** What the caller must do next. */
export type GridEditEffect =
  | { readonly kind: "none" }
  | { readonly kind: "unchanged" }
  | { readonly kind: "validate"; readonly transactionId: string; readonly cell: GridEditCell; readonly draft: string }
  | { readonly kind: "save"; readonly transactionId: string; readonly cell: GridEditCell; readonly value: GridCellValue };

/** A step of the session. */
export interface GridEditStep {
  readonly session: GridEditSession;
  readonly effect: GridEditEffect;
}

const IDLE: GridEditSession = { status: "idle" };
const NONE: GridEditEffect = { kind: "none" };

/** No editor open. */
export function idleGridEdit(): GridEditSession {
  return IDLE;
}

/** Opens the editor on a cell (Enter, F2, a double click), or starts it with a typed character (`seed`), which replaces the text. */
export function beginGridEdit(cell: GridEditCell, initial: string, seed?: string): GridEditSession {
  return { status: "editing", cell, initial, draft: seed ?? initial };
}

/** The open text of a session where the person can still type, or `null` (nothing open, a check or a save running). */
function openText(session: GridEditSession): GridEditText | null {
  return session.status === "editing" || session.status === "invalid" || session.status === "failed"
    ? { cell: session.cell, initial: session.initial, draft: session.draft }
    : null;
}

/** The session after typing: the new draft, and any earlier refusal cleared. A running check is dropped; a save is not touched. */
export function updateGridEditDraft(session: GridEditSession, draft: string): GridEditSession {
  if (session.status === "idle" || session.status === "saving") {
    return session;
  }
  return { status: "editing", cell: session.cell, initial: session.initial, draft };
}

/**
 * Commit (Enter, Tab, a click away): an unchanged draft closes with nothing to save; a refused one stays open with the
 * message; one only the server can check waits for `resolveGridEditValidation`; a valid one is saved with
 * `transactionId`. A failed save commits again the same way.
 */
export function commitGridEdit(
  session: GridEditSession,
  check: (draft: string) => GridEditCheck,
  transactionId: string,
): GridEditStep {
  const text = openText(session);
  if (text === null) {
    return { session, effect: NONE };
  }
  if (text.draft === text.initial && session.status !== "failed") {
    return { session: IDLE, effect: { kind: "unchanged" } };
  }
  const result = check(text.draft);
  if (result.kind === "invalid") {
    return { session: { ...text, status: "invalid", message: result.message }, effect: NONE };
  }
  if (result.kind === "async") {
    return {
      session: { ...text, status: "validating", transactionId },
      effect: { kind: "validate", transactionId, cell: text.cell, draft: text.draft },
    };
  }
  return {
    session: { ...text, status: "saving", transactionId, value: result.value },
    effect: { kind: "save", transactionId, cell: text.cell, value: result.value },
  };
}

/** The answer of an asynchronous check. An answer for another check (the person typed on) is ignored. */
export function resolveGridEditValidation(
  session: GridEditSession,
  transactionId: string,
  result: { readonly ok: true; readonly value: GridCellValue } | { readonly ok: false; readonly message: string },
): GridEditStep {
  if (session.status !== "validating" || session.transactionId !== transactionId) {
    return { session, effect: NONE };
  }
  const text: GridEditText = { cell: session.cell, initial: session.initial, draft: session.draft };
  if (!result.ok) {
    return { session: { ...text, status: "invalid", message: result.message }, effect: NONE };
  }
  return {
    session: { ...text, status: "saving", transactionId, value: result.value },
    effect: { kind: "save", transactionId, cell: text.cell, value: result.value },
  };
}

/** The end of a save: closed when saved; kept open as `failed`, with the draft, when not. An answer for another save is ignored. */
export function settleGridEdit(
  session: GridEditSession,
  transactionId: string,
  outcome: { readonly saved: true } | { readonly saved: false; readonly message: string },
): GridEditSession {
  if (session.status !== "saving" || session.transactionId !== transactionId) {
    return session;
  }
  if (outcome.saved) {
    return IDLE;
  }
  return { status: "failed", cell: session.cell, initial: session.initial, draft: session.draft, message: outcome.message };
}

/** Escape: the editor closes and the draft goes, on purpose. A save already running cannot be cancelled. */
export function cancelGridEdit(session: GridEditSession): {
  readonly session: GridEditSession;
  readonly discarded: string | null;
} {
  if (session.status === "saving") {
    return { session, discarded: null };
  }
  return { session: IDLE, discarded: session.status === "idle" ? null : session.draft };
}

/** The save mark of a session's cell. */
export function gridEditIndicator(session: GridEditSession): Exclude<GridEditSession["status"], "idle"> | null {
  return session.status === "idle" ? null : session.status;
}
