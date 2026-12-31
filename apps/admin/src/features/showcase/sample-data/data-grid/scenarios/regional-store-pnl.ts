// Scenario 2, Regional Store P&L: a geography tree (Malaysia → region → state → store) with revenue against plan,
// profit against last year and the gain or loss, rolled up exactly at every level. The rows are in depth-first order,
// each with its `parentId` and `depth`, so "expand to depth" and the tree's roll-ups read them as they are. The region
// cards are the KPI tiles, one per region.

import { z } from "zod";

import { defineSampleDataset, type SampleKpiInput } from "../toolkit/sample-dataset";
import { MALAYSIAN_REGIONS, MALAYSIAN_STATES, type SampleState } from "../toolkit/sample-places";
import type { SampleRandom } from "../toolkit/sample-random";
import { moneyBetween, percentOf, SAMPLE_CURRENCY, sumMinorUnits } from "../toolkit/sample-values";

/** Stores in each state: fixed, so the tree always has the same shape (1 + 5 + 16 + 48 rows). */
export const REGIONAL_STORES_PER_STATE = 3;

/** One node of the geography tree. Money is in sen; the percentages are in percent. */
export const RegionalStoreRowSchema = z.object({
  id: z.string(),
  parentId: z.string().nullable(),
  depth: z.int().min(0).max(3),
  level: z.enum(["country", "region", "state", "store"]),
  name: z.string(),
  revenue: z.int().min(0),
  plan: z.int().positive(),
  attainment: z.number().min(0),
  profit: z.int(),
  profitLastYear: z.int(),
  profitChange: z.int(),
  profitChangePercent: z.number(),
  margin: z.number(),
});

/** One node. */
export type RegionalStoreRow = z.output<typeof RegionalStoreRowSchema>;

/** The money of a node, before its percentages are worked out. */
interface Figures {
  readonly revenue: number;
  readonly plan: number;
  readonly profit: number;
  readonly profitLastYear: number;
}

/** A node from its place in the tree and its figures; every percentage is derived from the money. */
function nodeOf(
  place: Pick<RegionalStoreRow, "id" | "parentId" | "depth" | "level" | "name">,
  figures: Figures,
): RegionalStoreRow {
  const profitChange = figures.profit - figures.profitLastYear;
  return {
    ...place,
    ...figures,
    attainment: percentOf(figures.revenue, figures.plan),
    profitChange,
    profitChangePercent: percentOf(profitChange, Math.abs(figures.profitLastYear)),
    margin: percentOf(figures.profit, figures.revenue),
  };
}

/** The sum of the figures of some nodes, exact in sen. */
function rollUp(nodes: readonly Figures[]): Figures {
  return {
    revenue: sumMinorUnits(nodes.map((node): number => node.revenue)),
    plan: sumMinorUnits(nodes.map((node): number => node.plan)),
    profit: sumMinorUnits(nodes.map((node): number => node.profit)),
    profitLastYear: sumMinorUnits(nodes.map((node): number => node.profitLastYear)),
  };
}

/** A store's figures: some make a loss, some beat their plan. */
function storeFigures(random: SampleRandom): Figures {
  const revenue = moneyBetween(random, 900_000, 6_500_000);
  const margin = random.decimal(-0.06, 0.18, 3);
  const lastYearMargin = random.decimal(-0.04, 0.16, 3);
  return {
    revenue,
    plan: Math.round(revenue * random.decimal(0.85, 1.2, 3)),
    profit: Math.round(revenue * margin),
    profitLastYear: Math.round(revenue * random.decimal(0.9, 1.05, 3) * lastYearMargin),
  };
}

/** One state's subtree: the state, then its stores. */
function stateRows(random: SampleRandom, state: SampleState, parentId: string): RegionalStoreRow[] {
  const stores = Array.from({ length: REGIONAL_STORES_PER_STATE }, (_, index): RegionalStoreRow => {
    const town = random.pick(state.towns);
    return nodeOf(
      {
        id: `${state.code}-${String(index + 1)}`,
        parentId: state.code,
        depth: 3,
        level: "store",
        name: `${town} ${String(index + 1)}`,
      },
      storeFigures(random),
    );
  });
  return [nodeOf({ id: state.code, parentId, depth: 2, level: "state", name: state.name }, rollUp(stores)), ...stores];
}

/** One region's subtree: its node, and its states with their stores. */
interface RegionSubtree {
  readonly node: RegionalStoreRow;
  readonly rows: readonly RegionalStoreRow[];
}

/** The whole tree, depth first. */
function generate(random: SampleRandom, size: number): RegionalStoreRow[] {
  const regions = MALAYSIAN_REGIONS.map((region): RegionSubtree => {
    const id = `region-${region.toLowerCase().replace(" ", "-")}`;
    const states = MALAYSIAN_STATES.filter((state): boolean => state.region === region).flatMap((state): RegionalStoreRow[] =>
      stateRows(random, state, id),
    );
    const figures = rollUp(states.filter((row): boolean => row.level === "state"));
    return { node: nodeOf({ id, parentId: "MY", depth: 1, level: "region", name: region }, figures), rows: states };
  });
  const country = nodeOf(
    { id: "MY", parentId: null, depth: 0, level: "country", name: "Malaysia" },
    rollUp(regions.map((subtree): RegionalStoreRow => subtree.node)),
  );
  return [country, ...regions.flatMap((subtree): RegionalStoreRow[] => [subtree.node, ...subtree.rows])].slice(0, size);
}

/** The region cards: each region's revenue against its plan, and its profit against last year. */
function kpis(rows: readonly RegionalStoreRow[]): SampleKpiInput[] {
  return rows
    .filter((row): boolean => row.level === "region")
    .map((row): SampleKpiInput => ({
      id: row.id,
      label: row.name,
      format: { type: "currency", currency: SAMPLE_CURRENCY },
      value: { current: row.revenue, target: row.plan, previous: null },
    }));
}

/** Scenario 2's dataset. */
export const regionalStorePnlDataset = defineSampleDataset<RegionalStoreRow>({
  scenario: {
    id: "regional-store-pnl",
    number: "2",
    title: "Regional Store P&L",
    catalogue: "advanced",
    entry: "DataTable",
    preset: "financial",
  },
  mode: "eager",
  rowSchema: RegionalStoreRowSchema,
  rowId: (row): string => row.id,
  defaultSize: 1 + MALAYSIAN_REGIONS.length + MALAYSIAN_STATES.length * (1 + REGIONAL_STORES_PER_STATE),
  maxSize: 1 + MALAYSIAN_REGIONS.length + MALAYSIAN_STATES.length * (1 + REGIONAL_STORES_PER_STATE),
  columns: [
    { id: "name", header: "Geography", renderer: "text", pin: "left" },
    {
      id: "revenue",
      header: "Revenue",
      renderer: "currency",
      format: { type: "currency", currency: SAMPLE_CURRENCY },
      aggregation: "sum",
    },
    {
      id: "plan",
      header: "Plan",
      renderer: "currency",
      format: { type: "currency", currency: SAMPLE_CURRENCY },
      aggregation: "sum",
    },
    { id: "attainment", header: "Plan attainment", renderer: "progress", variant: "bar", format: { type: "percentage" } },
    {
      id: "profit",
      header: "Profit",
      renderer: "currency",
      format: { type: "currency", currency: SAMPLE_CURRENCY },
      aggregation: "sum",
    },
    { id: "profitChangePercent", header: "vs last year", renderer: "trend", format: { type: "percentage" } },
    {
      id: "profitChange",
      header: "Gain or loss",
      renderer: "bar",
      variant: "diverging",
      format: { type: "currency", currency: SAMPLE_CURRENCY },
      aggregation: "sum",
    },
    { id: "margin", header: "Margin", renderer: "percentage", format: { type: "percentage" } },
  ],
  generate,
  kpis,
});
