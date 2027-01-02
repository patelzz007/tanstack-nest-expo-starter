// @vitest-environment jsdom
// The parts the scenario examples share: the band writes each figure with its change, its target (met or missed,
// for either polarity) or nothing; the band feature rolls up only the rows its schema reads; a record is read back
// through its schema; the local command port applies what it is sent; a column's choices become presets; the Export
// menu saves to a sink when given one.
import type { GridFilterCondition, GridFilterGroup } from "@repo/contracts";
import { ColumnFormatSchema } from "@repo/ui-kit-logic";
import type { DataTableColumnDef, GridRowActionCommand } from "@repo/ui/components/data-table";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { z } from "zod";

import {
  choicePresets,
  compactMoneyKpi,
  exportingTo,
  localCommandPort,
  matchWith,
  recordOf,
  ScenarioKpiBand,
  scenarioKpiBand,
  tableKpiOf,
  withRecord,
} from "@/features/showcase/examples/data-table/data-table-scenario-parts";
import type { ShowcaseKpi } from "@/features/showcase/utils/showcase-presentation";

import { ServedDataTable } from "../../../../../../../../packages/ui/test/served-data-table";
import { installJsdomUiShims } from "../../../../../../test/showcase/jsdom-ui-shims";
import { UiKitTestProviders } from "../../../../../../test/showcase/providers";

afterEach((): void => {
  cleanup();
});

/** A KPI of the band, with every default filled. */
function kpi(id: string, value: Partial<ShowcaseKpi["value"]> & { readonly current: number }): ShowcaseKpi {
  return {
    id,
    label: id,
    format: ColumnFormatSchema.parse({ type: "number" }),
    value: { previous: null, target: null, forecast: null, history: [], polarity: "higher", flatTolerance: 0, ...value },
  };
}

/** The text of a KPI card. */
function card(id: string): string {
  return document.querySelector(`[data-kpi-id="${id}"]`)?.textContent ?? "";
}

describe("ScenarioKpiBand", () => {
  it("writes the change on the previous period, a target met or missed, or only the figure", () => {
    render(
      <ScenarioKpiBand
        label="Figures"
        kpis={[
          kpi("grew", { current: 120, previous: 100 }),
          kpi("met", { current: 5, target: 4 }),
          kpi("missed", { current: 3, target: 4 }),
          kpi("lowMet", { current: 2, target: 4, polarity: "lower" }),
          kpi("lowMissed", { current: 6, target: 4, polarity: "lower" }),
          kpi("plain", { current: 7 }),
          { ...kpi("bad", { current: 1.5 }), format: ColumnFormatSchema.parse({ type: "currency", currency: "MYR" }) },
        ]}
      />,
      { wrapper: UiKitTestProviders },
    );
    expect(screen.getByRole("region", { name: "Figures" })).toBeTruthy();
    expect(card("grew")).toContain("+20%");
    expect(card("grew")).toContain("vs previous period");
    expect(card("met")).toContain("Target 4");
    expect(card("met")).toContain("Up");
    expect(card("missed")).toContain("Down");
    expect(card("lowMet")).toContain("Up");
    expect(card("lowMissed")).toContain("Down");
    expect(card("plain")).toBe("plain7");
    expect(card("bad")).toContain("Not available");
  });
});

interface Item {
  readonly id: string;
  readonly amount: number;
}

const ItemSchema = z.object({ id: z.string(), amount: z.number() });
const COLUMNS: readonly DataTableColumnDef<Item>[] = [{ accessorKey: "amount", header: "Amount" }];

describe("scenarioKpiBand", () => {
  installJsdomUiShims();

  it("rolls up the rows its schema reads, above the table", async () => {
    const sum = vi.fn((items: readonly Item[]): readonly ShowcaseKpi[] => [
      kpi("total", { current: items.reduce((total, item) => total + item.amount, 0) }),
    ]);
    render(
      <ServedDataTable
        rows={[
          { id: "a", amount: 2 },
          { id: "b", amount: 3 },
        ]}
        columns={COLUMNS}
        getRowId={(item: Item): string => item.id}
        aria-label="Items"
        features={[scenarioKpiBand({ label: "Totals", schema: ItemSchema.extend({ amount: z.literal(2) }), kpis: sum })]}
      />,
      { wrapper: UiKitTestProviders },
    );
    await waitFor(() => expect(card("total")).toBe("total2"));
    expect(screen.getByRole("table", { name: "Items" })).toBeTruthy();
  });

  it("works the figures out again only when the rows change, not on every render of the table", async () => {
    const sum = vi.fn((items: readonly Item[]): readonly ShowcaseKpi[] => [
      kpi("total", { current: items.reduce((total, item) => total + item.amount, 0) }),
    ]);
    const features = [scenarioKpiBand({ label: "Totals", schema: ItemSchema, kpis: sum })];
    const first: readonly Item[] = [{ id: "a", amount: 2 }];
    /** The table over some items. */
    const table = (items: readonly Item[], label: string): React.JSX.Element => (
      <ServedDataTable
        rows={items}
        columns={COLUMNS}
        getRowId={(item: Item): string => item.id}
        aria-label={label}
        features={features}
      />
    );
    const { rerender } = render(table(first, "Items"), { wrapper: UiKitTestProviders });
    await waitFor(() => expect(card("total")).toBe("total2"));
    const once = sum.mock.calls.length;
    rerender(table(first, "Same items"));
    expect(screen.getByRole("table", { name: "Same items" })).toBeTruthy();
    expect(sum).toHaveBeenCalledTimes(once);
    rerender(table([...first, { id: "b", amount: 3 }], "More items"));
    await waitFor(() => expect(card("total")).toBe("total5"));
    expect(sum.mock.calls.length).toBeGreaterThan(once);
  });
});

describe("compactMoneyKpi", () => {
  it("writes money short and leaves any other figure as it is", () => {
    const money = {
      ...kpi("spend", { current: 52_649_234.46 }),
      format: ColumnFormatSchema.parse({ type: "currency", currency: "MYR" }),
    };
    const count = kpi("count", { current: 3 });
    expect(compactMoneyKpi(money).format).toEqual({ ...money.format, notation: "compact" });
    expect(compactMoneyKpi(count)).toBe(count);
  });
});

describe("tableKpiOf", () => {
  it("passes a number, currency or percentage format on to the strip, and leaves any other out", () => {
    const money = { ...kpi("spend", { current: 12 }), format: ColumnFormatSchema.parse({ type: "currency", currency: "MYR" }) };
    expect(tableKpiOf(money)).toEqual({ id: "spend", label: "spend", value: money.value, format: money.format });
    const text = { ...money, format: ColumnFormatSchema.parse({ type: "text" }) };
    expect(tableKpiOf(text)).toEqual({ id: "spend", label: "spend", value: money.value });
  });
});

describe("recordOf and withRecord", () => {
  it("read a row's record through its schema, or nothing", () => {
    expect(recordOf(ItemSchema, { original: { id: "a", amount: 1 } })).toEqual({ id: "a", amount: 1 });
    expect(recordOf(ItemSchema, { original: "other" })).toBeNull();
    expect(withRecord(ItemSchema, { original: { id: "a", amount: 1 } }, (item: Item): string => item.id)).toBe("a");
    expect(withRecord(ItemSchema, { original: 4 }, (item: Item): string => item.id)).toBeNull();
  });
});

describe("localCommandPort", () => {
  it("applies each command and reports it applied", async () => {
    const apply = vi.fn();
    const command: GridRowActionCommand = { type: "row.action", commandId: "c1", rowId: "r1", actionId: "go" };
    await expect(localCommandPort<GridRowActionCommand>(apply).execute(command, {})).resolves.toEqual({
      kind: "applied",
      commandId: "c1",
    });
    expect(apply).toHaveBeenCalledWith(command);
  });
});

describe("exportingTo", () => {
  it("is the Export menu, with the files saved to the sink given and downloaded without one", () => {
    const sink = { save: (): Promise<void> => Promise.resolve() };
    expect(exportingTo(undefined, { formats: ["csv"] }).id).toBe("exporting");
    expect(exportingTo(sink, { formats: ["csv"] }).config?.exporting?.formats).toEqual(["csv"]);
  });
});

describe("choicePresets", () => {
  it("makes one preset per choice, each the one choice of the column and no search", () => {
    expect(
      choicePresets("state", [
        { value: "ok", label: "Healthy" },
        { value: 2, label: "Two" },
      ]),
    ).toEqual([
      {
        id: "state:ok",
        label: "Healthy",
        filter: {
          kind: "group",
          combinator: "and",
          children: [{ kind: "condition", field: "state", operator: "in", values: ["ok"] }],
        },
        search: "",
      },
      {
        id: "state:2",
        label: "Two",
        filter: {
          kind: "group",
          combinator: "and",
          children: [{ kind: "condition", field: "state", operator: "in", values: ["2"] }],
        },
        search: "",
      },
    ]);
  });
});

describe("matchWith", () => {
  const BELOW: GridFilterCondition = { kind: "condition", field: "otif", operator: "lt", value: 95 };
  const CALL: GridFilterCondition = { kind: "condition", field: "call", operator: "eq", value: "Exit" };

  it("keeps the rows of a match that a condition also keeps, nesting the filter no deeper than it must", () => {
    expect(matchWith({ filter: null, search: "steel" }, BELOW)).toEqual({
      search: "steel",
      filter: { kind: "group", combinator: "and", children: [BELOW] },
    });
    expect(matchWith({ filter: { kind: "group", combinator: "and", children: [CALL] }, search: "" }, BELOW)).toEqual({
      search: "",
      filter: { kind: "group", combinator: "and", children: [CALL, BELOW] },
    });
    const either: GridFilterGroup = { kind: "group", combinator: "or", children: [CALL] };
    expect(matchWith({ filter: either, search: "" }, BELOW)).toEqual({
      search: "",
      filter: { kind: "group", combinator: "and", children: [either, BELOW] },
    });
  });
});
