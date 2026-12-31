import { describe, expect, it } from "vite-plus/test";

import {
  GRID_ALL_MATCHING,
  gridApplied,
  gridConflict,
  gridErr,
  gridOk,
  gridRejected,
  type GridResult,
  gridWarning,
  isGridOk,
  noRowsSelected,
} from "../../index";

describe("GridResult", () => {
  it("carries a value or an error, and tells them apart", () => {
    const good: GridResult<number, string> = gridOk(3);
    const bad: GridResult<number, string> = gridErr("broken");
    expect(good).toEqual({ ok: true, value: 3 });
    expect(bad).toEqual({ ok: false, error: "broken" });
    expect(isGridOk(good)).toBe(true);
    expect(isGridOk(bad)).toBe(false);
  });
});

describe("command results", () => {
  it("say a command was applied, rejected with issues, or met a conflict", () => {
    expect(gridApplied("c1")).toEqual({ kind: "applied", commandId: "c1" });
    expect(gridRejected("c1", "Not allowed", [{ rowId: "r1", columnId: "title", message: "Too long" }])).toEqual({
      kind: "rejected",
      commandId: "c1",
      reason: "Not allowed",
      issues: [{ rowId: "r1", columnId: "title", message: "Too long" }],
    });
    expect(gridRejected("c1", "Offline")).toEqual({ kind: "rejected", commandId: "c1", reason: "Offline", issues: [] });
    expect(gridConflict("c1", [{ rowId: "r1", columnId: null, message: "Changed by someone else" }])).toEqual({
      kind: "conflict",
      commandId: "c1",
      conflicts: [{ rowId: "r1", columnId: null, message: "Changed by someone else" }],
    });
  });
});

describe("row selection", () => {
  it("starts with no explicit ids and does not mean everything that matches", () => {
    expect(noRowsSelected()).toEqual({ kind: "explicit", ids: [] });
    expect(GRID_ALL_MATCHING).toBe("all-matching");
  });
});

describe("gridWarning", () => {
  it("builds a warning value with a code, a subject and a message", () => {
    expect(gridWarning("feature-repeated", "sorting", "sorting is listed twice")).toEqual({
      code: "feature-repeated",
      subject: "sorting",
      message: "sorting is listed twice",
    });
  });
});
