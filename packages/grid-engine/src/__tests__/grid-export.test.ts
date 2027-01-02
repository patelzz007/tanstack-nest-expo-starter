import type { GridExportRequest } from "@repo/contracts";
import { describe, expect, it } from "vite-plus/test";

import { only, ROWS, SAMPLE } from "../../test/grid-rows.js";
import { defineGridCatalog } from "../grid-catalog.js";
import { exportSheet, exportTable } from "../grid-export.js";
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

/** A record with money, a calendar day, a list and a boolean the grid names in words. */
interface Invoice {
  readonly id: string;
  readonly balance: number | null;
  readonly due: string;
  readonly tags: string;
  readonly paid: boolean;
}

const INVOICES = defineGridCatalog<Invoice>(
  [
    { name: "id", kind: "text", nullable: false, sortable: true, read: (row: Invoice): string => row.id },
    {
      name: "balance",
      kind: "number",
      nullable: true,
      sortable: true,
      read: (row: Invoice): number | null => row.balance,
      measure: { kind: "money", currency: "MYR" },
    },
    { name: "due", kind: "date", nullable: false, sortable: true, read: (row: Invoice): string => row.due },
    {
      name: "tags",
      kind: "multi",
      nullable: false,
      sortable: false,
      read: (row: Invoice): string => row.tags,
      readList: (row: Invoice): readonly string[] => row.tags.split(", "),
    },
    {
      name: "paid",
      kind: "boolean",
      nullable: false,
      sortable: true,
      read: (row: Invoice): boolean => row.paid,
      exportText: (row: Invoice): string => (row.paid ? "Paid" : "Open"),
    },
  ],
  { search: ["id"], id: "id" },
);

describe("exportSheet", () => {
  it("keeps each cell's value beside its text, and says what each column holds", () => {
    const sheet = exportSheet(SAMPLE, ROWS, request);

    expect(sheet.columns).toEqual([
      { header: "Name", kind: "text", currency: null },
      { header: "Score", kind: "number", currency: null },
      { header: "Active", kind: "boolean", currency: null },
      { header: "At", kind: "instant", currency: null },
    ]);
    expect([...sheet.rows].at(0)).toEqual([
      { text: "Epsilon", value: "Epsilon" },
      { text: "9", value: 9 },
      { text: "false", value: false },
      { text: "1970-01-01T09:00:06.000+09:00", value: 6000 },
    ]);
  });

  it("writes money with its currency, a day and a list as text, and a field's own words as text", () => {
    const rows: readonly Invoice[] = [{ id: "i1", balance: null, due: "2027-01-31", tags: "late, big", paid: true }];
    const sheet = exportSheet(rows, INVOICES, {
      sorting: [],
      filter: null,
      search: "",
      columns: [
        { field: "balance", header: "Balance" },
        { field: "due", header: "Due" },
        { field: "tags", header: "Tags" },
        { field: "paid", header: "Paid" },
      ],
      timeZone: "UTC",
    });

    expect(sheet.columns.map((column) => [column.kind, column.currency])).toEqual([
      ["number", "MYR"],
      ["text", null],
      ["text", null],
      ["text", null],
    ]);
    expect([...sheet.rows]).toEqual([
      [
        { text: "", value: null },
        { text: "2027-01-31", value: "2027-01-31" },
        { text: "late, big", value: "late, big" },
        { text: "Paid", value: "Paid" },
      ],
    ]);
  });

  it("refuses a column outside the allow-list", () => {
    expect(() => exportSheet(SAMPLE, ROWS, { ...request, columns: [{ field: "secret", header: "Secret" }] })).toThrow(
      GridRefusal,
    );
  });
});
