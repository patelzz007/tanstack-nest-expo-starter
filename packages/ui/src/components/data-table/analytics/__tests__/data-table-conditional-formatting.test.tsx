import {
  createMemoryGridWarnings,
  type ConditionalRuleInput,
  type FormulaConditionPort,
  type GridWarnings,
  type RowPredicate,
} from "@repo/ui-kit-logic";
import {
  conditionalFormatting,
  DataTable,
  grouping,
  type ConditionRow,
  type DataTableColumnDef,
  type DataTableFeature,
} from "@repo/ui/components/data-table";
import { cellRenderer, DataTableCell } from "@repo/ui/components/data-table-cells/registry/cell-registry";
import { cleanup, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";

import { accessibilityViolations } from "../../../../../test/axe";
import { SALE_COLUMNS, saleId, salesServer, type Sale } from "./analytics-fixtures";

/** Renders the sales with `features`, and returns the table. */
function renderSales(
  features: readonly DataTableFeature[],
  warnings: GridWarnings = createMemoryGridWarnings(),
  columns: readonly DataTableColumnDef<Sale>[] = SALE_COLUMNS,
): HTMLElement {
  render(
    <DataTable
      analyticsSource={salesServer().analytics}
      columns={columns}
      getRowId={saleId}
      aria-label="Sales"
      features={features}
      warnings={warnings}
    />,
  );
  return screen.queryByRole("treegrid", { name: "Sales" }) ?? screen.getByRole("table", { name: "Sales" });
}

/** The cell of `columnIndex` in the record `id`. */
function cellOf(table: HTMLElement, id: string, columnIndex: number): Element | null {
  return table.querySelectorAll(`[data-row-id="${id}"] td`).item(columnIndex);
}

const RULES: readonly ConditionalRuleInput[] = [
  {
    id: "big",
    columnId: "amount",
    condition: { kind: "threshold", operator: "gte", value: 1000 },
    style: { tone: "success", surface: "soft" },
  },
  {
    id: "huge",
    columnId: "amount",
    priority: 1,
    condition: { kind: "threshold", operator: "gte", value: 2000 },
    style: { tone: "danger", weight: "strong" },
  },
  {
    id: "bulk",
    scope: "row",
    columnId: "quantity",
    condition: { kind: "threshold", operator: "gte", value: 5 },
    style: { tone: "warning", surface: "soft" },
  },
];

describe("conditionalFormatting()", () => {
  it("styles cells with the design system's tones, the higher priority winning each facet", () => {
    const table = renderSales([conditionalFormatting({ rules: RULES })]);
    expect(cellOf(table, "1", 2)).toHaveClass("bg-success-soft", "text-success-foreground");
    // "big" (priority 0) sets the tone and surface; "huge" (priority 1) adds only the weight it alone sets.
    expect(cellOf(table, "3", 2)).toHaveClass("bg-success-soft", "font-semibold");
    expect(cellOf(table, "3", 2)).not.toHaveClass("text-destructive-foreground");
    expect(cellOf(table, "2", 2)?.className).not.toMatch(/soft|foreground/u);
  });

  it("styles a whole row by a row rule, and leaves columns without cell rules to the row", () => {
    const table = renderSales([conditionalFormatting({ rules: RULES })]);
    expect(table.querySelector('[data-row-id="4"]')).toHaveClass("bg-warning-soft");
    expect(table.querySelector('[data-row-id="1"]')?.className).not.toMatch(/warning/u);
    expect(cellOf(table, "4", 0)?.className).not.toMatch(/warning/u);
  });

  it("stops at a rule that says so", () => {
    const rules: readonly ConditionalRuleInput[] = [
      {
        id: "a",
        columnId: "amount",
        condition: { kind: "threshold", operator: "gt", value: 0 },
        style: { tone: "info" },
        stopIfTrue: true,
      },
      {
        id: "b",
        columnId: "amount",
        priority: 2,
        condition: { kind: "threshold", operator: "gt", value: 0 },
        style: { weight: "strong" },
      },
    ];
    const table = renderSales([conditionalFormatting({ rules })]);
    expect(cellOf(table, "1", 2)).toHaveClass("text-info-foreground");
    expect(cellOf(table, "1", 2)).not.toHaveClass("font-semibold");
  });

  it("asks a registered predicate, which reads the row by column id", () => {
    const north: RowPredicate<ConditionRow> = vi.fn(({ row }) => row.getValue("region") === "North" && row.id !== "6");
    const rules: readonly ConditionalRuleInput[] = [
      {
        id: "north",
        scope: "row",
        columnId: "region",
        condition: { kind: "predicate", predicateId: "north" },
        style: { weight: "strong" },
      },
    ];
    const table = renderSales([conditionalFormatting({ rules, predicates: new Map([["north", north]]) })]);
    expect(table.querySelector('[data-row-id="1"]')).toHaveClass("font-semibold");
    expect(table.querySelector('[data-row-id="6"]')).not.toHaveClass("font-semibold");
  });

  it("goes through the formula port, and a formula without one never matches", () => {
    const rules: readonly ConditionalRuleInput[] = [
      { id: "f", columnId: "product", condition: { kind: "formula", expression: '=product="B"' }, style: { tone: "info" } },
    ];
    const formula: FormulaConditionPort<ConditionRow> = {
      evaluate: (_expression, context) => ({ ok: true, value: context.getValue("product") === "B" }),
    };
    const first = renderSales([conditionalFormatting({ rules, formula })]);
    expect(cellOf(first, "2", 1)).toHaveClass("text-info-foreground");
    expect(cellOf(first, "1", 1)?.className).not.toMatch(/info/u);
    cleanup();
    const second = renderSales([conditionalFormatting({ rules })]);
    expect(cellOf(second, "2", 1)?.className).not.toMatch(/info/u);
  });

  it("warns about a rule it cannot use and keeps the others; throws for two rules with one id", () => {
    const warnings = createMemoryGridWarnings();
    const rules: readonly ConditionalRuleInput[] = [
      ...RULES,
      { id: "gone", columnId: "price", condition: { kind: "threshold", operator: "gt", value: 1 }, style: { tone: "info" } },
      { id: "who", columnId: "amount", condition: { kind: "predicate", predicateId: "nobody" }, style: { tone: "info" } },
    ];
    const table = renderSales([conditionalFormatting({ rules })], warnings);
    expect(warnings.list().map((warning) => warning.subject)).toEqual(["conditionalFormatting", "conditionalFormatting"]);
    expect(warnings.list().at(0)?.message).toMatch(/"gone".*the rule is left out\.$/u);
    expect(cellOf(table, "1", 2)).toHaveClass("bg-success-soft");
    cleanup();
    vi.spyOn(console, "error").mockImplementation((): void => undefined);
    expect(() => renderSales([conditionalFormatting({ rules: [...RULES, ...RULES] })])).toThrow(
      'Two conditional formatting rules share the id "big"',
    );
  });

  it("styles the cell around a registry renderer, under grouping too", () => {
    const columns: readonly DataTableColumnDef<Sale>[] = [
      ...SALE_COLUMNS.slice(0, 2),
      {
        accessorKey: "amount",
        header: "Amount",
        cell: ({ row, getValue }) => (
          <DataTableCell
            row={row.original}
            value={getValue<number>()}
            spec={cellRenderer<Sale, "currency">("currency", { currency: "MYR" })}
          />
        ),
      },
      { accessorKey: "quantity", header: "Quantity" },
    ];
    render(
      <DataTable
        analyticsSource={salesServer().analytics}
        columns={columns}
        getRowId={saleId}
        aria-label="Sales"
        features={[grouping(), conditionalFormatting({ rules: RULES })]}
        initialAnalyticsState={{ grouping: [{ column: "region" }] }}
      />,
    );
    const cell = cellOf(screen.queryByRole("treegrid") ?? screen.getByRole("table"), "3", 2);
    expect(cell).toHaveTextContent("RM 20.20");
    expect(cell).toHaveClass("bg-success-soft", "font-semibold");
  });

  it("has no serious accessibility violations", async () => {
    const { container } = render(
      <DataTable
        analyticsSource={salesServer().analytics}
        columns={SALE_COLUMNS}
        getRowId={saleId}
        caption="Sales"
        features={[conditionalFormatting({ rules: RULES })]}
      />,
    );
    expect(await accessibilityViolations(container)).toEqual([]);
  });
});
