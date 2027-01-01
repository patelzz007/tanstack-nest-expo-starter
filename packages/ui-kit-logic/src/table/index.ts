// The old web DataTable's shared rules, used only by the old code once plan 13.5 lands: cell-edit history, day
// filters, the pivot, the query object and row moves (#51; plan 13.6 deletes them with the old table). What the native
// DataTable still uses moved to `data-grid/native-table/`.

export * from "./edit-history";
export * from "./filters";
export * from "./pivot";
export * from "./query";
export * from "./reorder";
