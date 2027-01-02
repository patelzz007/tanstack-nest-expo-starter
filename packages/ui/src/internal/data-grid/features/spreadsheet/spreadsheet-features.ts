// The Spreadsheet's features (spec §5.7, ADR-0032). Each is a grid feature, registered through the Phase 1 engine, so
// a repeated one or one missing what it needs is turned off with a warning, never an error (answer 30). The engine's
// introspection says which are active; `spreadsheetCapabilities` reads their options from the list for the view.
// None registers a TanStack part: the Spreadsheet draws its own grid, and TanStack only takes its rows in.

import type {
  ConditionalRuleInput,
  FormulaFunctionRegistry,
  FormulaLimitsInput,
  FormulaNameDefinition,
  GridClipboard,
  GridIntrospection,
  SpreadsheetCellValidator,
} from "@repo/ui-kit-logic";

import type { GridFeature } from "../../grid-feature";

/** How the clipboard works. */
export interface SpreadsheetClipboardOptions {
  /** `valid-cells` (the default) pastes the cells that take the text and lists the rest; `all-or-nothing` pastes none then. */
  readonly pastePolicy?: "valid-cells" | "all-or-nothing" | undefined;
  /** A paste of more cells than this is shown first, even when every cell takes it. 1000 by default. */
  readonly confirmAbove?: number | undefined;
  /** The toolbar's clipboard. The browser's Clipboard API by default; a test or a native shell passes its own. */
  readonly clipboard?: GridClipboard | undefined;
}

/** How undo works. */
export interface SpreadsheetHistoryOptions {
  /** Steps per sheet: 100 by default (answer 48). */
  readonly limit?: number | undefined;
}

/** How formulas work. */
export interface SpreadsheetFormulaOptions {
  readonly functions?: FormulaFunctionRegistry | undefined;
  readonly limits?: FormulaLimitsInput | undefined;
  readonly names?: readonly FormulaNameDefinition[] | undefined;
}

/** How cells are formatted. */
export interface SpreadsheetFormattingOptions {
  /** The currency the toolbar's Currency format uses. `USD` by default. */
  readonly currency?: string | undefined;
  /** Conditional formatting rules over the first sheet's columns. */
  readonly rules?: readonly ConditionalRuleInput[] | undefined;
}

/** How what people type is checked beyond the columns' types. */
export interface SpreadsheetValidationOptions {
  readonly validator: SpreadsheetCellValidator;
}

/** A feature with its id fixed, so the union below is told apart by `id`. */
type Feature<TId extends string> = GridFeature & { readonly id: TId };

/** One Spreadsheet feature. */
export type SpreadsheetFeature =
  | Feature<"range-selection">
  | (Feature<"clipboard"> & { readonly options: SpreadsheetClipboardOptions })
  | Feature<"editing">
  | (Feature<"history"> & { readonly options: SpreadsheetHistoryOptions })
  | Feature<"fill-handle">
  | (Feature<"formatting"> & { readonly options: SpreadsheetFormattingOptions })
  | (Feature<"formulas"> & { readonly options: SpreadsheetFormulaOptions })
  | (Feature<"validation"> & { readonly options: SpreadsheetValidationOptions })
  | Feature<"sheets">;

/** Ranges: drag, Shift to extend, Ctrl/Cmd to add a range, row and column headers. Without it one cell is selected. */
export function rangeSelection(): SpreadsheetFeature {
  return { id: "range-selection", requires: [], tableFeatures: {} };
}

/** Copy, cut and paste, as TSV and plain text (answer 50), with a preview of pastes that fail or are large. */
export function clipboard(options: SpreadsheetClipboardOptions = {}): SpreadsheetFeature {
  return { id: "clipboard", requires: ["range-selection"], tableFeatures: {}, options };
}

/** Typing into cells: F2, Enter or a key to start, Enter or Tab to commit, Escape to cancel, Ctrl/Cmd+Enter for the range. */
export function editing(): SpreadsheetFeature {
  return { id: "editing", requires: ["range-selection"], tableFeatures: {} };
}

/** Undo and redo, per sheet. */
export function history(options: SpreadsheetHistoryOptions = {}): SpreadsheetFeature {
  return { id: "history", requires: ["editing"], tableFeatures: {}, options };
}

/** The fill handle and fill down, up, left and right. */
export function fillHandle(): SpreadsheetFeature {
  return { id: "fill-handle", requires: ["editing"], tableFeatures: {} };
}

/** The toolbar's format menu and conditional formatting. Column formats apply without it. */
export function formatting(options: SpreadsheetFormattingOptions = {}): SpreadsheetFeature {
  return { id: "formatting", requires: [], tableFeatures: {}, options };
}

/** Formulas in the columns that allow them, the formula bar, and named ranges in the name box. */
export function formulas(options: SpreadsheetFormulaOptions = {}): SpreadsheetFeature {
  return { id: "formulas", requires: [], tableFeatures: {}, options };
}

/** The consumer's validator, for edits and pastes. */
export function validation(options: SpreadsheetValidationOptions): SpreadsheetFeature {
  return { id: "validation", requires: ["editing"], tableFeatures: {}, options };
}

/** Sheet tabs: add, rename, remove (answer 32). */
export function sheets(): SpreadsheetFeature {
  return { id: "sheets", requires: [], tableFeatures: {} };
}

/** Every feature but validation, which needs the consumer's validator. */
export function spreadsheetPreset(): readonly SpreadsheetFeature[] {
  return [rangeSelection(), clipboard(), editing(), history(), fillHandle(), formatting(), formulas(), sheets()];
}

/** What the view may offer, from the active features. A feature turned off is `false` or `null`. */
export interface SpreadsheetCapabilities {
  readonly ranges: boolean;
  readonly clipboard: SpreadsheetClipboardOptions | null;
  readonly editing: boolean;
  readonly history: SpreadsheetHistoryOptions | null;
  readonly fill: boolean;
  readonly formatting: SpreadsheetFormattingOptions | null;
  readonly formulas: SpreadsheetFormulaOptions | null;
  readonly validation: SpreadsheetValidationOptions | null;
  readonly sheets: boolean;
}

const NONE: SpreadsheetCapabilities = {
  ranges: false,
  clipboard: null,
  editing: false,
  history: null,
  fill: false,
  formatting: null,
  formulas: null,
  validation: null,
  sheets: false,
};

/** The capabilities with one more active feature. */
function withFeature(capabilities: SpreadsheetCapabilities, feature: SpreadsheetFeature): SpreadsheetCapabilities {
  switch (feature.id) {
    case "range-selection":
      return { ...capabilities, ranges: true };
    case "clipboard":
      return { ...capabilities, clipboard: feature.options };
    case "editing":
      return { ...capabilities, editing: true };
    case "history":
      return { ...capabilities, history: feature.options };
    case "fill-handle":
      return { ...capabilities, fill: true };
    case "formatting":
      return { ...capabilities, formatting: feature.options };
    case "formulas":
      return { ...capabilities, formulas: feature.options };
    case "validation":
      return { ...capabilities, validation: feature.options };
    case "sheets":
      return { ...capabilities, sheets: true };
  }
}

/** The capabilities of the features the engine kept: the first entry of each active id. */
export function spreadsheetCapabilities(
  features: readonly SpreadsheetFeature[],
  active: GridIntrospection,
): SpreadsheetCapabilities {
  const seen = new Set<string>();
  return features.reduce((capabilities: SpreadsheetCapabilities, feature: SpreadsheetFeature): SpreadsheetCapabilities => {
    if (seen.has(feature.id) || !active.has(feature.id)) {
      return capabilities;
    }
    seen.add(feature.id);
    return withFeature(capabilities, feature);
  }, NONE);
}
