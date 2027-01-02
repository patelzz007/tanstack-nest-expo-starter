import { describe, expect, it } from "vite-plus/test";

import { isBulkTargetConfirmed } from "../../selection/selection-scope";
import {
  GRID_RECORD_COMMAND_TYPES,
  type GridAllMatchingTarget,
  gridAllMatchingTarget,
  gridCommandNeedsConfirmation,
  type GridRecordCommand,
  gridRowsTarget,
  gridTargetCount,
} from "../grid-record-commands";

const made = gridAllMatchingTarget({
  queryKey: "q",
  filter: null,
  search: "milk",
  excludedRowIds: ["a", "a", "b"],
  count: 10,
});
const everything: GridAllMatchingTarget = made.ok
  ? made.value
  : { kind: "all-matching", queryKey: "", filter: null, search: "", excludedRowIds: [], count: 0 };

describe("record targets", () => {
  it("name each picked row once", () => {
    expect(gridRowsTarget(["a", "b", "a"])).toEqual({ kind: "rows", rowIds: ["a", "b"] });
    expect(gridTargetCount(gridRowsTarget(["a", "b"]))).toBe(2);
  });

  it("carry the query, its exclusions and the confirmed count for every matching row", () => {
    expect(everything).toEqual({
      kind: "all-matching",
      queryKey: "q",
      filter: null,
      search: "milk",
      excludedRowIds: ["a", "b"],
      count: 10,
    });
    expect(gridTargetCount(everything)).toBe(10);
    expect(gridTargetCount({ ...everything, count: null })).toBeNull();
  });

  it("are the selection scope's bulk targets, so its confirmation rule applies to them", () => {
    expect(isBulkTargetConfirmed(gridRowsTarget(["a"]), null)).toBe(true);
    expect(isBulkTargetConfirmed(everything, null)).toBe(false);
    expect(isBulkTargetConfirmed(everything, { queryKey: "q", count: 10 })).toBe(true);
  });

  it("refuse a count that is not a whole number of rows", () => {
    expect(made.ok).toBe(true);
    expect(gridAllMatchingTarget({ ...everything, count: -1 })).toEqual({
      ok: false,
      error: { code: "invalid-count", message: "A count of rows is a whole number, 0 or more." },
    });
    expect(gridAllMatchingTarget({ ...everything, count: 1.5 }).ok).toBe(false);
  });
});

describe("record commands", () => {
  it("ask for confirmation exactly when they act on every matching row", () => {
    const rows = gridRowsTarget(["a"]);
    const commands: readonly GridRecordCommand<{ readonly name: string }>[] = [
      { type: "row.create", commandId: "1", draftId: "d", row: { name: "x" }, afterRowId: null },
      { type: "row.duplicate", commandId: "2", target: rows },
      { type: "row.delete", commandId: "3", target: everything, mode: "soft" },
      { type: "row.restore", commandId: "4", target: rows },
      { type: "row.move", commandId: "5", rowId: "a", beforeRowId: null },
      { type: "row.action", commandId: "6", actionId: "archive", rowId: "a" },
      { type: "row.bulk-action", commandId: "7", actionId: "archive", target: everything },
    ];
    expect(commands.map((command) => command.type)).toEqual(GRID_RECORD_COMMAND_TYPES);
    expect(commands.map((command) => gridCommandNeedsConfirmation(command))).toEqual([
      false,
      false,
      true,
      false,
      false,
      false,
      true,
    ]);
  });
});
