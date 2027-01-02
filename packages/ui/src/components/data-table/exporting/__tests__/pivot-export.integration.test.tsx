// Integration test "pivot + export" (spec §11.5): a server's cross-tab (the fake server's, through the grid engine),
// written through the export dialog and the kit's writers. The cross-tab becomes an export matrix here, as the pivot
// view does; what is tested is that the dialog exports the pivot on screen, not the records under it, as CSV and as an
// XLSX workbook.

import {
  type AggregateValue,
  type CellInput,
  type GroupKey,
  type PivotAxisNode,
  PivotConfigSchema,
  type PivotExportMatrix,
  type PivotExportRow,
  type PivotMeasureColumn,
  type PivotResult,
  analyticsPivotSource,
  emptyGridQuery,
  iso4217CurrencyMinorUnitLookup,
  loadServerPivot,
} from "@repo/ui-kit-logic";
import { DataTableExportMenu } from "@repo/ui/components/data-table/exporting/data-table-export-menu";
import { memorySink, textOf } from "@repo/ui/internal/data-grid/features/exporting/__tests__/export-fixtures";
import type { DataTableExportSource } from "@repo/ui/internal/data-grid/features/exporting/export-plan";
import { DEFAULT_EXPORTING_LABELS } from "@repo/ui/internal/data-grid/features/exporting/exporting-labels";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ExcelJS from "exceljs";
import { describe, expect, it, vi } from "vite-plus/test";

import { fakeGrid } from "../../../../../test/grid-fake";

/** One sale. */
interface Sale {
  readonly id: string;
  readonly region: string | null;
  readonly quarter: string;
  readonly amount: number;
}

const SALES: readonly Sale[] = [
  { id: "s1", region: "North", quarter: "Q1", amount: 100 },
  { id: "s2", region: "North", quarter: "Q1", amount: 50.5 },
  { id: "s3", region: "North", quarter: "Q2", amount: 25.25 },
  { id: "s4", region: "South", quarter: "Q1", amount: 10 },
  { id: "s5", region: null, quarter: "Q2", amount: 5 },
];

/** Regions down, quarters across, the sum of the amount: the fake server's pivot. */
const LOADED = await loadServerPivot(
  analyticsPivotSource(fakeGrid(SALES).analytics, { filter: null, search: "" }),
  PivotConfigSchema.parse({
    version: 1,
    rows: [{ field: "region" }],
    columns: [{ field: "quarter" }],
    values: [{ id: "amount", field: "amount", aggregations: ["sum"] }],
  }),
  { signal: new AbortController().signal, lookup: iso4217CurrencyMinorUnitLookup },
);
if (!LOADED.ok) throw new Error(LOADED.issues.join("; "));
const PIVOT: PivotResult = LOADED.value;

/** A group key in words. */
function keyText(key: GroupKey): string {
  return key.kind === "value" ? key.value : "(blank)";
}

/** An aggregate as an export cell: a decimal's number, nothing for an empty cell. */
function cellOf(value: AggregateValue): CellInput {
  return value.kind === "decimal" ? value.value.toApproximateNumber() : null;
}

/** The cross-tab as the export matrix the pivot feature will build: one column per quarter, then the row total. */
function matrixOf(pivot: PivotResult): PivotExportMatrix {
  const measure = pivot.measures.at(0);
  if (measure === undefined) throw new Error("The pivot has no measure.");
  const cells = (rowId: string | null): CellInput[] => [
    ...pivot.columns.leaves.map((leaf: PivotAxisNode): CellInput =>
      cellOf(pivot.cell(rowId, leaf.id, measure.value, measure.aggregator).value),
    ),
    cellOf(pivot.cell(rowId, null, measure.value, measure.aggregator).value),
  ];
  return {
    title: "Sales by region",
    rowHeaders: ["Region"],
    columns: [
      ...pivot.columns.leaves.map((leaf: PivotAxisNode) => ({ id: leaf.id, path: ["Quarter", keyText(leaf.key)] })),
      { id: "total", path: ["Quarter", "Total"] },
    ],
    valueType: "number",
    rows: pivot.rows.leaves.map((leaf: PivotAxisNode): PivotExportRow => ({
      kind: "data",
      id: leaf.id,
      labels: [keyText(leaf.key)],
      values: cells(leaf.id),
    })),
    totals: { label: "Total", values: cells(null) },
  };
}

/** The grid in pivot mode: the records on the page, the cross-tab on screen. */
const SOURCE: DataTableExportSource<Sale> = {
  title: "Sales",
  columns: [{ id: "amount", header: "Amount", value: (sale: Sale): string => String(sale.amount) }],
  rowId: (sale: Sale): string => sale.id,
  currentPage: SALES,
  loadedRows: SALES,
  selection: null,
  matchingCount: SALES.length,
  query: emptyGridQuery(50),
  timeZone: "UTC",
  pivot: matrixOf(PIVOT),
};

/** Exports the grid in the format named `name` through the dialog, and gives the saved file and the dialog. */
async function exportAs(name: string) {
  const user = userEvent.setup();
  const sink = memorySink();
  render(
    <DataTableExportMenu<Sale>
      formats={["csv", "xlsx"]}
      readSource={(): DataTableExportSource<Sale> => SOURCE}
      labels={DEFAULT_EXPORTING_LABELS}
      announce={vi.fn()}
      sink={sink}
    />,
  );
  await user.click(screen.getByRole("button", { name: "Export" }));
  await user.click(within(await screen.findByRole("menu")).getByRole("menuitem", { name }));
  const dialog = await screen.findByRole("dialog");
  expect(within(dialog).getByRole("radio", { name: "This page (3 rows)" })).toBeInTheDocument();
  await user.click(within(dialog).getByRole("button", { name: "Export" }));
  await waitFor(() => expect(sink.files).toHaveLength(1));
  return { file: sink.files.at(0), dialog };
}

describe("pivot + export", () => {
  it("names its measures", () => {
    expect(PIVOT.measures.map((measure: PivotMeasureColumn) => `${measure.value}:${measure.aggregator}`)).toEqual(["amount:sum"]);
  });

  it("writes the cross-tab on screen, not the records under it, as CSV", async () => {
    const { file, dialog } = await exportAs("CSV");
    expect(file?.name).toBe("Sales.csv");
    expect(textOf(file).split("\r\n")).toEqual([
      "Region,Q1,Q2,Total",
      "North,150.5,25.25,175.75",
      "South,10,,10",
      "(blank),,5,5",
    ]);
    // CSV holds one header row and records only, and the dialog says what it left out.
    expect(await within(dialog).findByText("CSV has one header row, so the header groups were left out.")).toBeInTheDocument();
    expect(within(dialog).getAllByRole("listitem")).toHaveLength(2);
  });

  it("writes the same cross-tab to an XLSX workbook, with numbers kept as numbers", async () => {
    const { file } = await exportAs("Excel (XLSX)");
    expect(file?.name).toBe("Sales.xlsx");
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(new Uint8Array(file?.bytes ?? new Uint8Array()).buffer);
    const sheet = workbook.worksheets.at(0);
    const rows: CellInput[][] = [];
    sheet?.eachRow((row) => {
      const values: CellInput[] = [];
      row.eachCell({ includeEmpty: true }, (cell) => {
        values.push(cell.text);
      });
      rows.push(values);
    });
    expect(rows.at(-4)).toEqual(["North", "150.5", "25.25", "175.75"]);
    expect(rows.at(-1)).toEqual(["Total", "160.5", "30.25", "190.75"]);
    expect(sheet?.getCell(rows.length - 3, 2).value).toBe(150.5);
  });
});
