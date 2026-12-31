// The in-memory model the spreadsheet's commands write to: records keyed by row id, each a map of column id to a cell
// value, in display order. Immutable from the outside. A transaction writes through a draft that copies only what it
// touches, so a failed command leaves the model it started from as it was.

import { z } from "zod";

import { mapValue } from "../../list/map-value";
import { GridDuplicateIdError } from "../selection/selection-layout";
import type { GridCellValue } from "../types/grid-command";

export type { GridCellValue } from "../types/grid-command";

// A cell's value is Phase 1's `GridCellValue` (`types/grid-command.ts`), the same type the write port's answers carry.
// Dates are numbers: epoch days for dates, epoch ms for instants.

/** The longest text one cell holds (Excel's own limit). */
export const GRID_MAX_CELL_TEXT_LENGTH = 32_767;

/** The schema of a cell value. A number must be finite. */
export const GridCellValueSchema = z.union([z.string().max(GRID_MAX_CELL_TEXT_LENGTH), z.number(), z.boolean(), z.null()]);

/** One row's values. A cell that is not stored is `null`; `null` is never stored. */
export type GridRecord = ReadonlyMap<string, GridCellValue>;

/** The record of a row the model does not hold. */
const EMPTY_RECORD: GridRecord = new Map();

/** The model: the known columns, the rows in display order, and each row's record. */
export interface GridRecordModel {
  readonly columnIds: readonly string[];
  readonly rowIds: readonly string[];
  readonly records: ReadonlyMap<string, GridRecord>;
}

/** A row as plain data: its id and its non-empty cells. What a model is built from and read back as. */
export interface GridRowSnapshot {
  readonly rowId: string;
  readonly values: readonly GridColumnValue[];
}

/** One column's value in a row. */
export interface GridColumnValue {
  readonly columnId: string;
  readonly value: GridCellValue;
}

/** A record of the known columns' non-empty values. */
function toRecord(values: readonly GridColumnValue[], columns: ReadonlySet<string>): Map<string, GridCellValue> {
  const record = new Map<string, GridCellValue>();
  for (const { columnId, value } of values) {
    if (columns.has(columnId) && value !== null) {
      record.set(columnId, value);
    }
  }
  return record;
}

/**
 * A model of these columns and rows. A duplicate row or column id throws `GridDuplicateIdError` (answer 7); a value for
 * a column the model does not know is left out.
 */
export function createGridRecordModel(columnIds: readonly string[], rows: readonly GridRowSnapshot[]): GridRecordModel {
  const columns = new Set<string>();
  for (const columnId of columnIds) {
    if (columns.has(columnId)) {
      throw new GridDuplicateIdError("column", columnId);
    }
    columns.add(columnId);
  }
  const records = new Map<string, GridRecord>();
  for (const row of rows) {
    if (records.has(row.rowId)) {
      throw new GridDuplicateIdError("row", row.rowId);
    }
    records.set(row.rowId, toRecord(row.values, columns));
  }
  return { columnIds, rowIds: rows.map((row) => row.rowId), records };
}

/** A cell's value; `null` for an empty cell, an unknown row or an unknown column. */
export function gridCellValue(model: GridRecordModel, rowId: string, columnId: string): GridCellValue {
  return model.records.get(rowId)?.get(columnId) ?? null;
}

/** The model as plain rows in display order, each with its non-empty cells in column order. */
export function gridModelSnapshot(model: GridRecordModel): readonly GridRowSnapshot[] {
  return model.rowIds.map((rowId): GridRowSnapshot => ({
    rowId,
    values: model.columnIds.flatMap((columnId): GridColumnValue[] => {
      const value = gridCellValue(model, rowId, columnId);
      return value === null ? [] : [{ columnId, value }];
    }),
  }));
}

/** Whether two models hold the same columns, rows, order and values. */
export function areGridModelsEqual(left: GridRecordModel, right: GridRecordModel): boolean {
  return (
    JSON.stringify([left.columnIds, gridModelSnapshot(left)]) === JSON.stringify([right.columnIds, gridModelSnapshot(right)])
  );
}

/** A row taken out of the model: where it was and what it held, so it can be put back. */
export interface GridRemovedRow {
  readonly rowId: string;
  readonly index: number;
  readonly values: readonly GridColumnValue[];
}

/** The writes a command makes, through a draft over one model. */
export interface GridModelDraft {
  readonly hasRow: (rowId: string) => boolean;
  readonly hasColumn: (columnId: string) => boolean;
  readonly value: (rowId: string, columnId: string) => GridCellValue;
  readonly rowIds: () => readonly string[];
  readonly columnIds: readonly string[];
  readonly setValue: (rowId: string, columnId: string, value: GridCellValue) => void;
  readonly insertRow: (rowId: string, index: number, values: readonly GridColumnValue[]) => void;
  readonly removeRows: (rowIds: ReadonlySet<string>) => readonly GridRemovedRow[];
  readonly finish: () => GridRecordModel;
}

/** A row's values as plain data, in column order. */
function recordValues(columnIds: readonly string[], record: GridRecord): GridColumnValue[] {
  return columnIds.flatMap((columnId): GridColumnValue[] => {
    const value = record.get(columnId) ?? null;
    return value === null ? [] : [{ columnId, value }];
  });
}

/**
 * A draft over a model. Reads see the writes made so far. The record map is copied on the first write, each record on
 * its first write, and the row order on the first insert or removal; the model the draft started from never changes.
 */
export function createGridModelDraft(model: GridRecordModel): GridModelDraft {
  const columns = new Set(model.columnIds);
  let records: Map<string, GridRecord> | null = null;
  let order: string[] | null = null;
  const owned = new Map<string, Map<string, GridCellValue>>();

  const writableRecords = (): Map<string, GridRecord> => {
    records ??= new Map(model.records);
    return records;
  };
  const writableOrder = (): string[] => {
    order ??= [...model.rowIds];
    return order;
  };
  const current = (): ReadonlyMap<string, GridRecord> => records ?? model.records;
  const writableRecord = (rowId: string): Map<string, GridCellValue> => {
    const all = writableRecords();
    const mine = owned.get(rowId) ?? new Map(mapValue(all, rowId, EMPTY_RECORD));
    owned.set(rowId, mine);
    all.set(rowId, mine);
    return mine;
  };

  return {
    hasRow: (rowId) => current().has(rowId),
    hasColumn: (columnId) => columns.has(columnId),
    value: (rowId, columnId) => current().get(rowId)?.get(columnId) ?? null,
    rowIds: () => order ?? model.rowIds,
    columnIds: model.columnIds,
    setValue: (rowId, columnId, value): void => {
      const record = writableRecord(rowId);
      if (value === null) {
        record.delete(columnId);
      } else {
        record.set(columnId, value);
      }
    },
    insertRow: (rowId, index, values): void => {
      const record = toRecord(values, columns);
      owned.set(rowId, record);
      writableRecords().set(rowId, record);
      writableOrder().splice(index, 0, rowId);
    },
    removeRows: (rowIds): readonly GridRemovedRow[] => {
      const removed: GridRemovedRow[] = [];
      const all = writableRecords();
      const kept = writableOrder().filter((rowId, index): boolean => {
        if (!rowIds.has(rowId)) {
          return true;
        }
        removed.push({ rowId, index, values: recordValues(model.columnIds, mapValue(all, rowId, EMPTY_RECORD)) });
        all.delete(rowId);
        owned.delete(rowId);
        return false;
      });
      order = kept;
      return removed;
    },
    finish: (): GridRecordModel =>
      records === null ? model : { columnIds: model.columnIds, rowIds: order ?? model.rowIds, records },
  };
}
