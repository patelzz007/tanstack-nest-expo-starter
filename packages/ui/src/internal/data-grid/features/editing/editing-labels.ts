// The copy of DataTable cell editing, in English by default; a grid passes its own through `editing({ labels })`, and a
// `UiKitLabelsProvider` lays the language pack's over it (the `dataGrid` family's `editing` block). The validation
// problems are the domain's codes (`GridEditProblem`), each said here, so a refused value reads in the language on
// screen; a consumer's own check speaks for itself.

import type { GridEditProblem } from "@repo/ui-kit-logic";

import { DEFAULT_REFUSALS_LABELS, type RefusalsLabels } from "../../refusals/refusal-reason";

/** What each validation problem says. */
export interface EditingProblemLabels {
  readonly required: string;
  readonly notANumber: string;
  readonly tooPrecise: (places: number) => string;
  readonly tooSmall: (minimum: number) => string;
  readonly tooSmallExclusive: (minimum: number) => string;
  readonly tooBig: (maximum: number) => string;
  readonly tooBigExclusive: (maximum: number) => string;
  readonly tooShort: (minimum: number) => string;
  readonly tooLong: (maximum: number) => string;
  readonly tooFew: (minimum: number) => string;
  readonly tooMany: (maximum: number) => string;
  readonly notWhole: string;
  readonly invalidOption: string;
  readonly invalidFormat: string;
  readonly invalid: string;
}

/** The copy of cell editing. */
export interface EditingLabels {
  /** The accessible name of an open editor: the column and the row. */
  readonly editor: (column: string, row: string) => string;
  /** The name of a card's edit button, for the column. */
  readonly edit: (column: string) => string;
  /** Said when an editor opens, with the keys that close it. */
  readonly editing: (column: string, row: string) => string;
  /** Said when an editor closes without saving. */
  readonly cancelled: string;
  /** The words of a cell whose save is on its way. */
  readonly saving: string;
  /** Said when a save applied. */
  readonly saved: (column: string, row: string) => string;
  /** Said, and shown on the cell, when the handler refused a save, with its reason. */
  readonly rejected: (column: string, row: string, reason: string) => string;
  /** Why the server refused a change, when it says it as a code. */
  readonly refusals: RefusalsLabels;
  /** Said, and shown on the cell, when a save met someone else's change. */
  readonly conflict: (column: string, row: string) => string;
  /** Said, and shown on the cell, when a save did not reach the handler. */
  readonly unavailable: (column: string, row: string) => string;
  /** Said after an undo or a redo. */
  readonly undone: (column: string, row: string) => string;
  readonly redone: (column: string, row: string) => string;
  readonly nothingToUndo: string;
  readonly nothingToRedo: string;
  /** The toolbar's buttons, and what their tooltips say they take back or again. */
  readonly undo: string;
  readonly redo: string;
  readonly undoStep: (column: string, row: string) => string;
  readonly redoStep: (column: string, row: string) => string;
  /** A card's editor buttons. */
  readonly save: string;
  readonly cancel: string;
  /** The placeholder of a choice with nothing picked. */
  readonly empty: string;
  readonly problem: EditingProblemLabels;
}

/** A number as the English pack writes it (grouped: 1,000). */
function english(value: number): string {
  return value.toLocaleString("en");
}

/** The English copy. */
export const DEFAULT_EDITING_LABELS: EditingLabels = {
  editor: (column: string, row: string): string => `${column} of ${row}`,
  edit: (column: string): string => `Edit ${column}`,
  editing: (column: string, row: string): string => `Editing ${column} of ${row}. Enter saves, Escape cancels.`,
  cancelled: "Edit cancelled",
  saving: "Saving",
  saved: (column: string, row: string): string => `${column} of ${row} saved`,
  rejected: (column: string, row: string, reason: string): string => `${column} of ${row} not saved: ${reason}`,
  refusals: DEFAULT_REFUSALS_LABELS,
  conflict: (column: string, row: string): string =>
    `${column} of ${row} not saved: someone else changed it. The latest value is shown.`,
  unavailable: (column: string, row: string): string =>
    `${column} of ${row} not saved: the change did not go through. Try again.`,
  undone: (column: string, row: string): string => `Undone: ${column} of ${row}`,
  redone: (column: string, row: string): string => `Redone: ${column} of ${row}`,
  nothingToUndo: "Nothing to undo",
  nothingToRedo: "Nothing to redo",
  undo: "Undo",
  redo: "Redo",
  undoStep: (column: string, row: string): string => `Undo the edit to ${column} of ${row}`,
  redoStep: (column: string, row: string): string => `Redo the edit to ${column} of ${row}`,
  save: "Save",
  cancel: "Cancel",
  empty: "None",
  problem: {
    required: "Enter a value.",
    notANumber: "Enter a number.",
    tooPrecise: (places: number): string => {
      if (places === 0) return "Enter a whole amount.";
      return `Use at most ${english(places)} decimal ${places === 1 ? "place" : "places"}.`;
    },
    tooSmall: (minimum: number): string => `Enter ${english(minimum)} or more.`,
    tooSmallExclusive: (minimum: number): string => `Enter more than ${english(minimum)}.`,
    tooBig: (maximum: number): string => `Enter ${english(maximum)} or less.`,
    tooBigExclusive: (maximum: number): string => `Enter less than ${english(maximum)}.`,
    tooShort: (minimum: number): string => `Use at least ${english(minimum)} ${minimum === 1 ? "character" : "characters"}.`,
    tooLong: (maximum: number): string => `Use at most ${english(maximum)} ${maximum === 1 ? "character" : "characters"}.`,
    tooFew: (minimum: number): string => (minimum === 1 ? "Pick at least one." : `Pick at least ${english(minimum)}.`),
    tooMany: (maximum: number): string => (maximum === 1 ? "Pick only one." : `Pick at most ${english(maximum)}.`),
    notWhole: "Enter a whole number.",
    invalidOption: "Pick one of the options.",
    invalidFormat: "This is not in the right form.",
    invalid: "This value cannot be saved.",
  },
};

/** What a validation problem says, in the labels' language. */
export function editProblemMessage(problem: GridEditProblem, labels: EditingProblemLabels): string {
  switch (problem.code) {
    case "required":
      return labels.required;
    case "not-a-number":
      return labels.notANumber;
    case "too-precise":
      return labels.tooPrecise(problem.places);
    case "too-small":
      return problem.inclusive ? labels.tooSmall(problem.minimum) : labels.tooSmallExclusive(problem.minimum);
    case "too-big":
      return problem.inclusive ? labels.tooBig(problem.maximum) : labels.tooBigExclusive(problem.maximum);
    case "too-short":
      return labels.tooShort(problem.minimum);
    case "too-long":
      return labels.tooLong(problem.maximum);
    case "too-few":
      return labels.tooFew(problem.minimum);
    case "too-many":
      return labels.tooMany(problem.maximum);
    case "not-whole":
      return labels.notWhole;
    case "invalid-option":
      return labels.invalidOption;
    case "invalid-format":
      return labels.invalidFormat;
    case "invalid":
      return labels.invalid;
    case "custom":
      return problem.message;
  }
}
