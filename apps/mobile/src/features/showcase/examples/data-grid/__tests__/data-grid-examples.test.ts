import type { ShowcaseRow } from "@repo/contracts";
import { MobileEmployeeRowSchema, MobilePersonRowSchema, MobileProductRowSchema } from "@repo/contracts/showcase/mobile";
import type { DataGridCellsChangeDetails } from "@repo/ui-native/lib/data-grid";

import { storedRows } from "../../../../../../test/fake-showcase-api";
import { serverSortOf } from "../../file-type/file-type-6";
import { moveMessage, moveTarget, moveWrites } from "../data-grid-14";
import { totalFooter } from "../data-grid-24";
import { statisticsFooter } from "../data-grid-25";
import { aggregateFooter } from "../data-grid-26";
import { branchQuery, openIds } from "../data-grid-30";
import { parseName, productCellWrites } from "../data-grid-31";
import { metricTotal } from "../data-grid-32";
import { statusFilter } from "../data-grid-34";
import { countStatuses, statusesFilter } from "../data-grid-crud";
import { type DataGridSamplePerson } from "../data-grid-sample-people";
import {
  formatUsd,
  METRIC_ROWS,
  parseCount,
  productStatus,
  summaryOf,
  type Employee,
  type EmployeeFigures,
  type Product,
} from "../data-grid-sample-records";

/** The rows the API holds for a dataset, read through `parse`. */
function rowsOf<TRow>(datasetId: string, parse: (row: ShowcaseRow) => TRow): TRow[] {
  return (storedRows(datasetId) ?? []).map(parse);
}

const PEOPLE: readonly DataGridSamplePerson[] = rowsOf("mobile-people", (row) => MobilePersonRowSchema.parse(row));
const EMPLOYEES: readonly Employee[] = rowsOf("mobile-employees-12", (row) => MobileEmployeeRowSchema.parse(row));

/** The first item of a list a test needs to exist. */
function firstOf<T>(list: readonly T[]): T {
  const [item] = list;
  if (item === undefined) {
    throw new Error("The list is empty");
  }
  return item;
}

describe("the DataGrid examples' records", () => {
  it("are the API's rows, each read by its schema", () => {
    expect(PEOPLE).toHaveLength(12);
    expect(EMPLOYEES).toHaveLength(12);
    const metrics = rowsOf("mobile-metrics", (row) => METRIC_ROWS.parse(row));
    expect(metrics).toHaveLength(1000);
    expect(firstOf(metrics).metrics).toHaveLength(36);
  });

  it("summarise numbers, and nothing as zeros", () => {
    expect(
      summaryOf(
        new Map([
          ["x:sum", 15],
          ["x:min", 2],
          ["x:max", 9],
          ["x:average", 5],
        ]),
        "x",
      ),
    ).toEqual({
      sum: 15,
      min: 2,
      max: 9,
      average: 5,
    });
    expect(summaryOf(new Map(), "x")).toEqual({ sum: 0, min: 0, max: 0, average: 0 });
    expect(formatUsd(1234.5)).toBe("$1,234.50");
  });

  it("read stock as a status and a cell's text as a count", () => {
    expect(productStatus(0)).toBe("Sold out");
    expect(productStatus(4)).toBe("Low stock");
    expect(productStatus(40)).toBe("In stock");
    expect(parseCount(" 1,200 ")).toBe(1200);
    expect(parseCount("")).toBeUndefined();
    expect(parseCount("many")).toBeUndefined();
  });

  it("add a row's metrics for its total", () => {
    expect(metricTotal({ id: "m", index: 0, metrics: [1, 2, 3] })).toBe(6);
  });
});

describe("what the examples send the server", () => {
  it("asks for a branch by its parent, in the server's order", () => {
    expect(branchQuery("dept-1")).toEqual(
      expect.objectContaining({
        sorting: [],
        filter: {
          kind: "group",
          combinator: "and",
          children: [{ kind: "condition", field: "parentId", operator: "eq", value: "dept-1" }],
        },
      }),
    );
  });

  it("filters by one status or several, and by none with no filter", () => {
    expect(statusFilter(null)).toBeNull();
    expect(statusFilter("Blocked")?.children).toEqual([{ kind: "condition", field: "status", operator: "eq", value: "Blocked" }]);
    expect(statusesFilter([])).toBeNull();
    expect(statusesFilter(["Active", "Pending"])?.children).toEqual([
      { kind: "condition", field: "status", operator: "in", values: ["Active", "Pending"] },
    ]);
  });

  it("reads the server's status counts, and none it did not count", () => {
    expect(countStatuses(null)).toEqual({ Active: 0, Inactive: 0, Pending: 0, Blocked: 0 });
    expect(
      countStatuses({
        facets: [
          { field: "role", values: [{ value: "Engineer", count: 9 }], otherCount: 0 },
          {
            field: "status",
            values: [
              { value: "Active", count: 3 },
              { value: "Blocked", count: 1 },
            ],
            otherCount: 0,
          },
        ],
      }),
    ).toEqual({ Active: 3, Inactive: 0, Pending: 0, Blocked: 1 });
  });

  it("sorts files folders first by name, either way round, and other columns as they are", () => {
    expect(serverSortOf([{ id: "name", desc: false }])).toEqual([
      { id: "kind", desc: true },
      { id: "name", desc: false },
    ]);
    expect(serverSortOf([{ id: "name", desc: true }])).toEqual([
      { id: "kind", desc: false },
      { id: "name", desc: true },
    ]);
    expect(serverSortOf([{ id: "size", desc: true }])).toEqual([{ id: "size", desc: true }]);
  });

  it("takes a typed product name trimmed, and no blank one", () => {
    expect(parseName("  Earbuds ")).toBe("Earbuds");
    expect(parseName("   ")).toBeUndefined();
  });

  it("writes a product's changed cells as the API's fields", () => {
    const product: Product = firstOf(rowsOf("mobile-products", (row) => MobileProductRowSchema.parse(row)));
    const details: DataGridCellsChangeDetails<Product> = {
      source: "paste",
      rejected: [],
      changes: [
        { rowId: product.id, columnId: "name", row: product, previousValue: product.name, value: "Renamed" },
        { rowId: product.id, columnId: "stock", row: product, previousValue: product.stock, value: 2 },
        { rowId: product.id, columnId: "price", row: product, previousValue: product.price, value: "12.5" },
        { rowId: product.id, columnId: "stock", row: product, previousValue: product.stock, value: null },
      ],
    };
    expect(productCellWrites(details)).toEqual([
      { rowId: product.id, columnId: "name", value: "Renamed" },
      { rowId: product.id, columnId: "stock", value: 2 },
      { rowId: product.id, columnId: "price", value: 12.5 },
      { rowId: product.id, columnId: "stock", value: 0 },
    ]);
  });
});

describe("what the examples say", () => {
  it("names a move by the row it went before or after, and nothing for a row that stayed", () => {
    const first = firstOf(PEOPLE);
    const second = firstOf(PEOPLE.slice(1));
    const people = [first, second];
    expect(moveMessage(people, { rowId: "a", from: 0, to: 1 })).toBe(`Moved ${first.name} after ${second.name}`);
    expect(moveMessage(people, { rowId: "b", from: 1, to: 0 })).toBe(`Moved ${second.name} before ${first.name}`);
    expect(moveMessage(people, { rowId: "a", from: 0, to: 0 })).toBe("Nothing moved");
    expect(moveMessage(people, { rowId: "z", from: 5, to: 0 })).toBe("Nothing moved");
  });

  it("sends a move before the row it lands on going up, before the next row going down, and last past the end", () => {
    const [first, second, third] = [firstOf(PEOPLE), firstOf(PEOPLE.slice(1)), firstOf(PEOPLE.slice(2))];
    const people = [first, second, third];
    expect(moveTarget(people, { rowId: third.id, from: 2, to: 0 })).toEqual({ rowId: third.id, beforeRowId: first.id });
    expect(moveTarget(people, { rowId: first.id, from: 0, to: 1 })).toEqual({ rowId: first.id, beforeRowId: third.id });
    expect(moveTarget(people, { rowId: first.id, from: 0, to: 2 })).toEqual({ rowId: first.id, beforeRowId: null });
    expect(moveTarget(people, { rowId: first.id, from: 0, to: 0 })).toBeNull();
    expect(moveTarget(people, { rowId: "z", from: 5, to: 0 })).toBeNull();
    expect(moveTarget(people, { rowId: first.id, from: 0, to: -1 })).toBeNull();
    expect(moveTarget(people, { rowId: first.id, from: 0, to: 3 })).toBeNull();
    expect(moveWrites(people, { rowId: first.id, from: 0, to: 0 })).toEqual([]);
    expect(moveWrites(people, { rowId: third.id, from: 2, to: 0 })).toEqual([
      { kind: "move", datasetId: "mobile-people-order", rowId: third.id, beforeRowId: first.id, version: null },
    ]);
  });

  it("lists the open rows of a tree", () => {
    expect(openIds({ "dept-1": true, "team-2": false, "team-3": true })).toEqual(["dept-1", "team-3"]);
    expect(openIds(true)).toEqual([]);
  });

  it("writes the API's sums, ranges, averages and counts in the footers", () => {
    const figures: EmployeeFigures = {
      balance: { sum: 1250, min: 100, max: 900, average: 416.67 },
      transactions: { sum: 9, min: 1, max: 5, average: 3 },
      count: 3,
      active: 2,
    };
    expect(JSON.stringify(totalFooter(figures))).toContain(formatUsd(1250));
    expect(JSON.stringify(statisticsFooter(figures))).toContain("2 active of 3");
    expect(aggregateFooter(figures)).toHaveLength(1);
    expect(EMPLOYEES).toHaveLength(12);
  });
});
