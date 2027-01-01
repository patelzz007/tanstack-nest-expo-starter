// @vitest-environment jsdom
// The business scenarios' shared parts: the key-figure strip (a change on the previous period, a share of a target,
// money rounded to whole sen, a figure it cannot write), the scenario frame, the index of rows by id and the pretend
// server's export of every matching row.
import type { GridQuery } from "@repo/contracts";
import {
  createGridFieldCatalog,
  createMemoryGridWarnings,
  groupPathId,
  PLATFORM_DISPLAY_REGION,
  type ServerExportRequest,
} from "@repo/ui-kit-logic";
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vite-plus/test";

import {
  ExtraScenario,
  firstGroupOpen,
  indexRows,
  KPI_NOT_AVAILABLE,
  kpiChangeOf,
  kpiValueText,
  localServerExport,
} from "@/features/showcase/examples/data-table/data-table-extra-shared";
import {
  orderManagementDataset,
  projectManagementDataset,
  revenueAnalyticsDataset,
  type SampleKpi,
} from "@/features/showcase/sample-data/data-grid";

import { accessibilityViolations } from "../../../../../../../../packages/ui/test/axe";

const REGION = { ...PLATFORM_DISPLAY_REGION, locale: "en-MY" };

/** The figure `id` of a list. */
function kpiOf(kpis: readonly SampleKpi[], id: string): SampleKpi {
  const found = kpis.find((kpi) => kpi.id === id);
  if (found === undefined) {
    throw new Error(`no figure ${id}`);
  }
  return found;
}

afterEach((): void => {
  cleanup();
});

describe("the key figures", () => {
  const revenue = kpiOf(revenueAnalyticsDataset.kpis(revenueAnalyticsDataset.rows().toArray()), "revenue");
  const spent = kpiOf(projectManagementDataset.kpis(projectManagementDataset.rows().toArray()), "spent");
  const averageOrder = kpiOf(orderManagementDataset.kpis(orderManagementDataset.rows().toArray()), "averageOrder");

  it("writes a change on the previous period as a signed percentage", () => {
    expect(kpiChangeOf(revenue, REGION)).toMatchObject({ status: "change", label: expect.stringMatching(/^[+-−]?\d/u) });
  });

  it("writes a figure with a target and no previous value as its share of the target", () => {
    expect(kpiChangeOf(spent, REGION)).toMatchObject({ status: "noPrevious", label: expect.stringMatching(/% of target$/u) });
  });

  it("writes no line under a figure with neither", () => {
    expect(kpiChangeOf(averageOrder, REGION)).toBeUndefined();
  });

  it("rounds an average of money to whole sen, and says so when a figure cannot be written", () => {
    expect(kpiValueText(averageOrder, REGION)).toMatch(/^RM/u);
    expect(kpiValueText({ ...averageOrder, format: { type: "localDate", style: "date" } }, REGION)).toBe(KPI_NOT_AVAILABLE);
  });

  it("frames a scenario: its figures as a named list, its own controls, then its table", async () => {
    render(
      <ExtraScenario
        kpis={[revenue, spent]}
        kpiLabel="Revenue figures"
        comparisonLabel="on last year"
        actions={<button type="button">Undo</button>}
      >
        <p>The table</p>
      </ExtraScenario>,
    );
    const strip = screen.getByRole("region", { name: "Revenue figures" });
    expect(within(strip).getAllByRole("listitem")).toHaveLength(2);
    expect(strip.textContent).toContain("on last year");
    expect(screen.getByRole("button", { name: "Undo" })).toBeTruthy();
    expect(await accessibilityViolations(document.body)).toEqual([]);
  });

  it("leaves the strip and the controls out when a scenario has neither", () => {
    render(
      <ExtraScenario kpis={[]}>
        <p>The table</p>
      </ExtraScenario>,
    );
    expect(screen.queryByRole("region")).toBeNull();
    expect(document.querySelector("[data-slot=extra-scenario]")?.childElementCount).toBe(1);
  });
});

describe("the index of rows", () => {
  it("finds each row by its id", () => {
    const rows = [
      { id: "a", name: "First" },
      { id: "b", name: "Second" },
    ];
    expect(indexRows(rows, (row) => row.id).get("b")?.name).toBe("Second");
  });
});

describe("the first group open", () => {
  it("opens only the group that sorts first, by its value's id, and none without values", () => {
    expect(firstGroupOpen(["Scale", "Growth", "Enterprise", "Growth"])).toEqual({
      default: "collapsed",
      except: [groupPathId([{ kind: "value", value: "Enterprise" }])],
    });
    expect(firstGroupOpen([])).toEqual({ default: "collapsed", except: [] });
  });
});

describe("the pretend server's export", () => {
  interface Fruit {
    readonly id: string;
    readonly name: string;
    readonly stock: number;
  }
  const FRUIT: readonly Fruit[] = [
    { id: "f1", name: "Apple", stock: 4 },
    { id: "f2", name: "Banana", stock: 0 },
    { id: "f3", name: "Cherry", stock: 9 },
  ];
  const exportFruit = localServerExport<Fruit>({
    rows: () => FRUIT,
    catalog: createGridFieldCatalog<Fruit>(
      [
        { id: "name", kind: "text", label: "Name", read: (fruit): string => fruit.name },
        { id: "stock", kind: "number", label: "Stock", read: (fruit): number => fruit.stock },
      ],
      createMemoryGridWarnings(),
    ),
    columns: [
      { id: "name", header: "Name", value: (fruit) => fruit.name },
      { id: "stock", header: "Stock", type: "number", value: (fruit) => fruit.stock },
    ],
    rowId: (fruit): string => fruit.id,
    title: "Fruit",
  });

  /** A request for `format` under `query`'s filter and sort, the columns and the rows left out as given. */
  function request(
    overrides: Partial<ServerExportRequest<GridQuery>> & { readonly filter?: GridQuery["filter"] },
  ): ServerExportRequest<GridQuery> {
    const { filter = null, ...rest } = overrides;
    return {
      format: "csv",
      query: {
        filter,
        search: "",
        sorting: [{ field: "stock", direction: "desc", nulls: "last" }],
        pagination: { kind: "offset", pageIndex: 0, pageSize: 1 },
        grouping: [],
      },
      excludedIds: [],
      columnIds: ["stock", "name", "gone"],
      values: "raw",
      formulas: "values",
      fileName: "fruit.csv",
      signal: undefined,
      ...rest,
    };
  }

  it("writes every row the query matches, past the page, in the columns and order asked, less the rows left out", async () => {
    const answer = await exportFruit(
      request({
        excludedIds: ["f3"],
        filter: {
          kind: "group",
          combinator: "and",
          children: [{ kind: "condition", field: "stock", operator: "gte", value: 0 }],
        },
        signal: new AbortController().signal,
      }),
    );
    expect(answer.file.name).toBe("fruit.csv");
    const text = new TextDecoder().decode(answer.file.bytes).replace(/^\uFEFF/u, "");
    expect(text.split("\r\n").filter((line) => line.length > 0)).toEqual(["Stock,Name", "4,Apple", "0,Banana"]);
  });

  it("writes JSON too, and refuses a query its fields cannot answer or a format it cannot write", async () => {
    const json = await exportFruit(request({ format: "json", fileName: "fruit.json" }));
    expect(json.file.mediaType).toContain("json");
    await expect(
      exportFruit(
        request({
          filter: {
            kind: "group",
            combinator: "and",
            children: [{ kind: "condition", field: "colour", operator: "eq", value: "red" }],
          },
        }),
      ),
    ).rejects.toThrow();
    await expect(exportFruit(request({ format: "pdf" }))).rejects.toThrow();
  });
});
