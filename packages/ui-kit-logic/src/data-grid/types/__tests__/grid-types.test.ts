import { describe, expect, it } from "vite-plus/test";

import { gridApplied, gridConflict, gridErr, gridOk, gridRejected, type GridResult, gridWarning, isGridOk } from "../../index";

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
      cells: [],
    });
    expect(gridConflict("c2", [], [{ rowId: "r1", columnId: "title", server: "Theirs" }]).cells).toEqual([
      { rowId: "r1", columnId: "title", server: "Theirs" },
    ]);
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
