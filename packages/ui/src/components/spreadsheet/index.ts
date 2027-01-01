// The Spreadsheet's public entry (ADR-0049): `@repo/ui/components/spreadsheet`. The component, its features and
// preset, its columns, labels and events, and the domain types its props use.

export type {
  GridCellSelection,
  GridClipboard,
  GridCommandPort,
  GridDocument,
  GridQueryPort,
  GridTransaction,
  GridTransactionCommand,
  SpreadsheetCellValidator,
  SpreadsheetValidationInput,
  SpreadsheetValidationResult,
  SpreadsheetSheetInput,
} from "@repo/ui-kit-logic";
export { workbookColumn } from "@repo/ui-kit-logic";
export {
  clipboard,
  editing,
  fillHandle,
  formatting,
  formulas,
  history,
  rangeSelection,
  sheets,
  spreadsheetPreset,
  validation,
  type SpreadsheetClipboardOptions,
  type SpreadsheetFeature,
  type SpreadsheetFormattingOptions,
  type SpreadsheetFormulaOptions,
  type SpreadsheetHistoryOptions,
  type SpreadsheetValidationOptions,
} from "../../internal/data-grid/features/spreadsheet/spreadsheet-features";
export {
  DEFAULT_SPREADSHEET_LABELS,
  type SpreadsheetLabels,
} from "../../internal/data-grid/features/spreadsheet/spreadsheet-labels";
export type { SpreadsheetColumn, SpreadsheetRowPosition } from "../../internal/data-grid/features/spreadsheet/spreadsheet-model";
export type {
  SpreadsheetFilter,
  SpreadsheetFilterOperator,
  SpreadsheetQuery,
  SpreadsheetSort,
} from "../../internal/data-grid/features/spreadsheet/spreadsheet-query";
export type {
  SpreadsheetState,
  SpreadsheetTransactionEvent,
} from "../../internal/data-grid/features/spreadsheet/use-spreadsheet-controller";
export type { SpreadsheetDensity } from "./spreadsheet-grid";
export { Spreadsheet, SPREADSHEET_DATA_SHEET_ID, type SpreadsheetProps } from "./spreadsheet";
