import { createFormulaEngine } from "@repo/ui-kit-logic";
import { describe, expect, it } from "vite-plus/test";

import { projectBudgetDataset } from "../scenarios/project-budget";
import { sumMinorUnits } from "../toolkit/sample-values";
import { checkDataset, fingerprintOf } from "./dataset-checks";

describe("scenario 26, Project Budget", () => {
  it("passes every dataset check, its workbook included", () => {
    checkDataset(projectBudgetDataset);
  });

  it("rolls workstreams up into their project, and holds contingency on the project only", () => {
    const rows = projectBudgetDataset.rows().toArray();
    const ids = new Set(rows.map((row): string => row.id));
    for (const row of rows) {
      expect(row.parentId === null).toBe(row.depth === 0);
      if (row.parentId !== null) {
        expect(ids.has(row.parentId)).toBe(true);
        expect(row.contingency).toBe(0);
        expect(row.decision).toBeNull();
      }
      expect(row.forecast).toBe(row.actual + row.estimateToComplete);
      expect(row.atRisk).toBe(row.forecast > row.budget + row.contingency);
      expect(row.decision !== null).toBe(row.atRisk && row.depth === 0);
      expect(row.startDate <= row.endDate).toBe(true);
    }
    for (const project of rows.filter((row): boolean => row.depth === 0)) {
      const streams = rows.filter((row): boolean => row.parentId === project.id);
      expect(streams).toHaveLength(3);
      expect(project.budget).toBe(sumMinorUnits(streams.map((row): number => row.budget)));
      expect(project.actual).toBe(sumMinorUnits(streams.map((row): number => row.actual)));
    }
    expect(new Set(rows.map((row): string => row.status))).toEqual(new Set(["on track", "watch", "at risk"]));
  });

  it("works the workbook's flags out to the rows' own", () => {
    const workbook = projectBudgetDataset.workbook?.();
    const engine = createFormulaEngine(workbook ?? {});
    for (const row of projectBudgetDataset
      .rows()
      .toArray()
      .filter((candidate): boolean => candidate.depth === 0)) {
      expect(engine.valueOf({ sheetId: "budget", rowId: row.id, columnId: "atRisk" })).toEqual({
        kind: "number",
        value: row.atRisk ? 1 : 0,
      });
      const budget = engine.valueOf({ sheetId: "budget", rowId: row.id, columnId: "budget" });
      // The workbook holds ringgit, as the Spreadsheet reads it; the row holds sen.
      expect(budget).toEqual({ kind: "number", value: row.budget / 100 });
    }
    expect(fingerprintOf(projectBudgetDataset)).toMatchInlineSnapshot(`"e56102e5"`);
  });
});
