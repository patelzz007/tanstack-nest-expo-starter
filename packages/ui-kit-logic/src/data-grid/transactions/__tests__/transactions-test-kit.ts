// Builders the transaction tests share.

import type { GridCommand, GridTransaction, GridTransactionOrigin } from "../commands";
import { createGridRecordModel, type GridCellValue, type GridRecordModel } from "../record-model";
import { applyGridTransaction, type GridTransactionApplied } from "../transaction";

/** A model of columns `name`, `qty` and `due`, and rows `r0` … from `[name, qty]` pairs. */
export function sheet(rows: readonly (readonly [string, number])[]): GridRecordModel {
  return createGridRecordModel(
    ["name", "qty", "due"],
    rows.map(([name, qty], index) => ({
      rowId: `r${String(index)}`,
      values: [
        { columnId: "name", value: name },
        { columnId: "qty", value: qty },
      ],
    })),
  );
}

/** A transaction of commands. */
export function tx(id: string, commands: readonly GridCommand[], origin: GridTransactionOrigin = "edit"): GridTransaction {
  return { id, origin, commands };
}

/** A set-cells command of one cell. */
export function setCell(rowId: string, columnId: string, value: GridCellValue): GridCommand {
  return { type: "set-cells", cells: [{ rowId, columnId, value }] };
}

/** Applies a transaction the test knows applies. */
export function applied(model: GridRecordModel, transaction: GridTransaction): GridTransactionApplied {
  const result = applyGridTransaction(model, transaction, {});
  if (!result.ok) {
    throw new Error(`refused: ${result.error.code}`);
  }
  return result;
}
