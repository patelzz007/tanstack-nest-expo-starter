// One DataTable cell's edit (spec §5.7 "Editing"): start, draft, validate, commit or cancel, as a pure state machine.
// It differs from the Spreadsheet's text session (`transactions/edit-session.ts`) in two ways the records table needs.
// Its drafts are typed (the text of a number box, or a picked date, option or list), and a commit closes the editor at
// once: the save that follows is optimistic and lives in `cell-writes.ts`, so the person moves on while it is sent,
// and a refusal rolls the cell back there rather than holding the editor open.

import { gridErr, gridOk, type GridResult } from "../types/grid-result";
import type { GridEditProblem } from "./edit-problem";
import { areGridEditValuesEqual, type GridEditCell, type GridEditValue, isSameGridEditCell } from "./edit-value";

/** What an editor holds: the text typed so far (text, number, money and percent cells) or a picked value. */
export type GridEditDraft =
  | { readonly kind: "text"; readonly text: string }
  | { readonly kind: "value"; readonly value: GridEditValue };

/** What every open session knows: its cell, the value it opened on, and the draft. */
interface GridOpenEdit {
  readonly cell: GridEditCell;
  readonly initial: GridEditValue;
  readonly draft: GridEditDraft;
}

/** The session: nothing open, a draft being made, or a draft the column refused, with why. */
export type GridCellEditSession =
  | { readonly status: "idle" }
  | (GridOpenEdit & { readonly status: "editing" })
  | (GridOpenEdit & { readonly status: "invalid"; readonly problem: GridEditProblem });

/** Reads a draft as the value to write, or says why it cannot be written (parsing and the column's rule together). */
export type GridCellEditCheck = (draft: GridEditDraft) => GridResult<GridEditValue, GridEditProblem>;

/** What the caller must do after a commit. */
export type GridCellEditEffect =
  | { readonly kind: "none" }
  | { readonly kind: "unchanged"; readonly cell: GridEditCell }
  | { readonly kind: "write"; readonly cell: GridEditCell; readonly previous: GridEditValue; readonly value: GridEditValue };

/** A step of the session. */
export interface GridCellEditStep {
  readonly session: GridCellEditSession;
  readonly effect: GridCellEditEffect;
}

const IDLE: GridCellEditSession = { status: "idle" };
const NONE: GridCellEditEffect = { kind: "none" };

/** No editor open. */
export function idleGridCellEdit(): GridCellEditSession {
  return IDLE;
}

/** A text draft. */
export function gridTextDraft(text: string): GridEditDraft {
  return { kind: "text", text };
}

/** A picked-value draft. */
export function gridValueDraft(value: GridEditValue): GridEditDraft {
  return { kind: "value", value };
}

/** Opens the editor on `cell`, holding `initial` (the value shown) and starting from `draft` (it, or a typed key). */
export function startGridCellEdit(cell: GridEditCell, initial: GridEditValue, draft: GridEditDraft): GridCellEditSession {
  return { status: "editing", cell, initial, draft };
}

/** The open part of a session, or `null` when nothing is open. */
function openOf(session: GridCellEditSession): GridOpenEdit | null {
  return session.status === "idle" ? null : { cell: session.cell, initial: session.initial, draft: session.draft };
}

/**
 * The session after the person changed the draft. A draft the column refused is checked again as it changes (with
 * `check`, when given), so the message goes as soon as the value is right, and never appears before a first commit.
 */
export function draftGridCellEdit(
  session: GridCellEditSession,
  draft: GridEditDraft,
  check?: GridCellEditCheck,
): GridCellEditSession {
  const open = openOf(session);
  if (open === null) return session;
  const next: GridOpenEdit = { ...open, draft };
  if (session.status !== "invalid" || check === undefined) return { ...next, status: "editing" };
  const result = check(draft);
  return result.ok ? { ...next, status: "editing" } : { ...next, status: "invalid", problem: result.error };
}

/**
 * Commit (Enter, Tab, a pick, a click away): a refused draft stays open with its problem; a valid one closes the editor
 * and asks for a write, unless it is the value the cell already holds, which closes with nothing to send.
 */
export function commitGridCellEdit(session: GridCellEditSession, check: GridCellEditCheck): GridCellEditStep {
  const open = openOf(session);
  if (open === null) return { session, effect: NONE };
  const result = check(open.draft);
  if (!result.ok) return { session: { ...open, status: "invalid", problem: result.error }, effect: NONE };
  if (areGridEditValuesEqual(result.value, open.initial))
    return { session: IDLE, effect: { kind: "unchanged", cell: open.cell } };
  return { session: IDLE, effect: { kind: "write", cell: open.cell, previous: open.initial, value: result.value } };
}

/** Escape: the editor closes and the draft goes, on purpose. The cell keeps the value it had. */
export function cancelGridCellEdit(session: GridCellEditSession): GridCellEditSession {
  return session.status === "idle" ? session : IDLE;
}

/** Whether the session is open on `cell`. */
export function isEditingGridCell(session: GridCellEditSession, cell: GridEditCell): boolean {
  return session.status !== "idle" && isSameGridEditCell(session.cell, cell);
}

/** A check that reads a draft with `read` and then applies the column's `rule`. */
export function gridEditCheckOf(
  read: (draft: GridEditDraft) => GridResult<GridEditValue, GridEditProblem>,
  rule: (value: GridEditValue) => GridEditProblem | null,
): GridCellEditCheck {
  return (draft: GridEditDraft): GridResult<GridEditValue, GridEditProblem> => {
    const value = read(draft);
    if (!value.ok) return value;
    const problem = rule(value.value);
    return problem === null ? gridOk(value.value) : gridErr(problem);
  };
}
