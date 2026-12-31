// @repo/ui/components/data-table (#51, ADR-0031): the component, its types, and the port types a consumer implements.

export { DataTable, type DataTableColumnDef, type DataTableFeature, type DataTableProps } from "./data-table";
export type { GridColumnMeta, GridFeatureContext } from "@repo/ui/internal/data-grid";
export type {
  GridCallOptions,
  GridClipboard,
  GridClock,
  GridCommandBase,
  GridCommandPort,
  GridCommandResult,
  GridLoadError,
  GridPreferencesStore,
  GridQueryCapabilities,
  GridQueryPort,
  GridRowSelection,
  GridTimeZoneSource,
  GridWarning,
  GridWarnings,
} from "@repo/ui-kit-logic";
