import type { GridExportRequest } from "@repo/contracts";
import { describe, expect, it } from "vite-plus/test";

import { only, ROWS, SAMPLE } from "../../test/grid-rows.js";
import { exportTable } from "../grid-export.js";
import { GridRefusal } from "../grid-refusal.js";

const request: GridExportRequest = {
  sorting: [{ field: "score", direction: "desc", nulls: "last" }],
  filter: only({ kind: "condition", field: "amount", operator: "gte", value: 10 }),
  search: "",
  columns: [
    { field: "name", header: "Name" },
    { field: "score", header: "Score" },
    { field: "active", header: "Active" },
    { field: "at", header: "At" },
  ],
  timeZone: "Asia/Tokyo",
};

describe("exportTable", () => {
  it("writes every match in the order asked for, in the columns asked for, instants in the viewer's zone", () => {
    const table = exportTable(SAMPLE, ROWS, request);

    expect(table.header).toEqual(["Name", "Score", "Active", "At"]);
    expect([...table.rows]).toEqual([
      ["Epsilon", "9", "false", "1970-01-01T09:00:06.000+09:00"],
      ["Gamma 10", "7", "true", "1970-01-01T09:00:03.000+09:00"],
      ["Alpha", "5", "true", "1970-01-01T09:00:01.000+09:00"],
      ["beta", "", "false", "1970-01-01T09:00:02.000+09:00"],
    ]);
  });

  it("refuses a column outside the allow-list before it writes anything", () => {
    const columns = [{ field: "secret", header: "Secret" }];
    const call = (): object => exportTable(SAMPLE, ROWS, { ...request, columns });

    expect(call).toThrow(GridRefusal);
    expect(call).toThrow(
      expect.objectContaining({ fieldErrors: { "body.columns.0.field": ["No column secret can be exported"] } }),
    );
  });

  it("refuses a filter on a field outside the allow-list before it writes anything", () => {
    const filter = only({ kind: "condition", field: "secret", operator: "isEmpty" });

    expect(() => exportTable(SAMPLE, ROWS, { ...request, filter })).toThrow(
      expect.objectContaining({ fieldErrors: { "body.filter.children.0.field": ["No column secret can be filtered"] } }),
    );
  });
});
