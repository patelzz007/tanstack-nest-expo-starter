// @vitest-environment jsdom
import { ColumnFormatSchema } from "@repo/ui-kit-logic";
import { screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import {
  dataTableKpis,
  kpiComparison,
  kpiFigures,
  kpisFromFigures,
  kpisOverRows,
  kpiValueText,
  ScenarioKpiBand,
} from "@/features/showcase/examples/data-table/data-table-scenario-kit-16-30";
import { storeKpiBoardDataset, type SampleKpi } from "@/features/showcase/sample-data/data-grid";
import type { ShowcaseKpi } from "@/features/showcase/utils/showcase-presentation";

import { kpiLabels, kpiTile, pageViolations, renderScenario, useScenarioHarness } from "./data-table-scenario-16-30-harness";

useScenarioHarness();

/** The store board's three figures: sales against the prior year, goal pace against its target, and a count. */
const [SALES, PACE, STORES] = storeKpiBoardDataset.kpis(storeKpiBoardDataset.rows().toArray());

/** A figure of the board, or a failure when the dataset changed shape. */
function figure(kpi: SampleKpi | undefined): SampleKpi {
  if (kpi === undefined) throw new Error("The store board has three key figures.");
  return kpi;
}

/** `kpi` with another value. */
function withValue(kpi: SampleKpi, value: Partial<SampleKpi["value"]>): SampleKpi {
  return { ...kpi, value: { ...kpi.value, ...value } };
}

describe("the key-figure band of scenarios 16 to 30", () => {
  it("writes money in ringgit, compact when asked, percentages and counts in en-MY", () => {
    const sales = figure(SALES);
    expect(kpiValueText(123_456, sales.format)).toBe("RM 1,234.56");
    if (sales.format.type !== "currency") throw new Error("Sales is money.");
    expect(kpiValueText(1_234_500_000, { ...sales.format, notation: "compact" })).toBe("RM 12.3M");
    expect(kpiValueText(12.5, figure(PACE).format)).toBe("12.5%");
    expect(kpiValueText(1234.567, figure(STORES).format)).toBe("1,234.57");
  });

  it("compares with the previous period first, then the target, and says when there is nothing to compare", () => {
    const sales = figure(SALES);
    expect(kpiComparison(withValue(sales, { current: 110, previous: 100 }), "vs prior year")).toEqual({
      change: { status: "change", direction: "up", sentiment: "positive", label: "+10%" },
      comparisonLabel: "vs prior year",
    });
    expect(kpiComparison(withValue(sales, { current: 90, previous: 100, polarity: "lower" }), "vs prior year").change).toEqual({
      status: "change",
      direction: "down",
      sentiment: "positive",
      label: "-10%",
    });
    expect(
      kpiComparison(withValue(sales, { current: 110, previous: 100, polarity: "lower" }), "vs prior year").change,
    ).toMatchObject({
      sentiment: "negative",
    });
    expect(
      kpiComparison(withValue(sales, { current: 110, previous: 100, polarity: "neutral" }), "vs prior year").change,
    ).toMatchObject({
      sentiment: "neutral",
    });
    expect(kpiComparison(withValue(sales, { current: 100, previous: 100 }), "vs prior year").change).toMatchObject({
      direction: "flat",
      sentiment: "neutral",
    });
    const pace = figure(PACE);
    expect(kpiComparison(withValue(pace, { current: 95, target: 100 }), "vs prior year")).toEqual({
      change: { status: "change", direction: "down", sentiment: "negative", label: "-5%" },
      comparisonLabel: "vs target 100%",
    });
    expect(kpiComparison(withValue(sales, { current: 5, previous: 0 }), "vs prior year")).toEqual({
      change: { status: "noPrevious", label: "Nothing to compare vs prior year" },
      comparisonLabel: undefined,
    });
    expect(kpiComparison(figure(STORES), "vs prior year")).toEqual({ change: undefined, comparisonLabel: undefined });
  });

  it("draws one tile per figure, in order, in a named band", async () => {
    renderScenario(<ScenarioKpiBand kpis={[figure(SALES), figure(PACE), figure(STORES)]} label="Store figures" />);
    expect(kpiLabels("Store figures")).toEqual(["sales", "goalPace", "stores"]);
    expect(kpiTile("stores").textContent).toContain("94");
    expect(kpiTile("sales").textContent).toContain("vs prior period");
    expect(screen.getByRole("region", { name: "Store figures" })).toBeDefined();
    expect(await pageViolations()).toEqual([]);
  });

  it("hands the analytics strip each key figure as written, and one in a compiled pattern as a plain number", () => {
    const sales = figure(SALES);
    const patterned = { ...sales, format: ColumnFormatSchema.parse({ type: "numberPattern", pattern: "#,##0" }) };
    const dated = { ...sales, format: ColumnFormatSchema.parse({ type: "datePattern", pattern: "dd/MM/yyyy" }) };
    expect(dataTableKpis([sales, patterned, dated]).map((kpi) => kpi.format)).toEqual([sales.format, undefined, undefined]);
  });
});

describe("kpisOverRows", () => {
  /** A figure that rolls `columnId` up with `aggregation`. */
  function sourced(aggregation: NonNullable<ShowcaseKpi["source"]>["aggregation"]): ShowcaseKpi {
    return { ...SALES, id: aggregation, source: { columnId: "amount", aggregation } };
  }
  const PLAIN: ShowcaseKpi = { ...SALES, source: undefined };
  const AGGREGATIONS = [sourced("sum"), sourced("count"), sourced("average"), sourced("min"), sourced("max")];

  it("rolls each sourced figure up over the rows, leaving out a cell that is not a number", () => {
    const rows = [{ amount: 2 }, { amount: 6 }, { amount: "n/a" }, {}];
    const currents = kpisOverRows([...AGGREGATIONS, PLAIN], rows).map((kpi) => kpi.value.current);
    expect(currents).toEqual([8, 2, 4, 2, 6, PLAIN.value.current]);
  });

  it("gives zero for every roll-up of no rows", () => {
    expect(kpisOverRows(AGGREGATIONS, []).map((kpi) => kpi.value.current)).toEqual([0, 0, 0, 0, 0]);
  });
});

describe("the key figures the API works out", () => {
  const SUM: ShowcaseKpi = { ...SALES, id: "sales", source: { columnId: "amount", aggregation: "sum" } };
  const COUNT: ShowcaseKpi = { ...SALES, id: "orders", source: { columnId: "id", aggregation: "count" } };
  const PLAIN: ShowcaseKpi = { ...SALES, source: undefined };

  it("asks for the figure of each one that rolls up a column", () => {
    expect(kpiFigures([SUM, PLAIN, COUNT])).toEqual([
      { field: "amount", aggregation: "sum" },
      { field: "id", aggregation: "count" },
    ]);
  });

  it("reads each from the API's figures, keeping the dataset's value where the API gave none", () => {
    const figures = new Map([["amount:sum", 1250]]);
    expect(kpisFromFigures([SUM, COUNT, PLAIN], figures).map((kpi) => kpi.value.current)).toEqual([
      1250,
      COUNT.value.current,
      PLAIN.value.current,
    ]);
  });
});
