// ReUI Advanced scenario 2, Regional Store P&L (PRESETS.md §2): a geography tree, Malaysia → region → state → store,
// with revenue against plan, profit against last year and the gain or loss, and a card per region above it. A "show
// down to" control opens the tree to one level; each row still opens and closes on its own. A side sheet opens any
// node on three tabs.
//
// The plain path: tree rows (`expanding()`) are drawn only by the plain table, and every parent row already holds the
// exact sums of its children, so the roll-ups need no `aggregation()` or `totals()`. The region cards read the region
// rows, not a column sum, which over a tree would count each store at every level; so they stay put while the tree
// opens and closes.
//
// Everything runs on the API (#51, D3): the tree comes a level at a time, each open node's children read when it
// opens and sorted among themselves there; which nodes a level opens and each level's gain-or-loss scale are the
// API's groups of the nodes (by parent, and by depth); a sheet's breakdown reads the node's own level.

import { type RegionalStoreRow, RegionalStoreRowSchema, SHOWCASE_CURRENCY } from "@repo/contracts/showcase";
import type { CellTone, NumberFormatInput } from "@repo/ui-kit-logic";
import {
  analyticsCell,
  columnPinning,
  columnVisibility,
  DataTable,
  expanding,
  keyboardNavigation,
  sideSheet,
  sorting,
  type DataTableColumnDef,
  type DataTableFeature,
  type GridRowLabel,
  type GridState,
} from "@repo/ui/components/data-table";
import {
  BarCell,
  cellRenderer,
  CurrencyCell,
  PercentageCell,
  ProgressCell,
  TrendCell,
} from "@repo/ui/components/data-table-cells/data-table-cells";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@repo/ui/components/tabs";
import { ToggleGroup, ToggleGroupItem } from "@repo/ui/components/toggle-group";
import * as React from "react";

import {
  type ShowcaseDatasetFigure,
  type ShowcaseGroupFigures,
  useShowcaseDatasetGroupFigures,
  useShowcaseDatasetLevel,
  useShowcaseDatasetMeta,
  useShowcaseDatasetSource,
} from "@/features/showcase/application/showcase-dataset-source";
import { showcaseKpisOf } from "@/features/showcase/utils/showcase-presentation";

import { compactMoneyKpi, ScenarioKpiBand, withRecord } from "./data-table-scenario-parts";

/** The deepest level of the tree: a store. */
const STORE_DEPTH = 3;

/** The dataset the scenario reads: the 70 nodes of the tree, on the API. */
export const REGIONAL_STORE_DATASET = "regional-store-pnl";

/** The levels the tree can be opened down to, shallowest first. */
export const LEVELS = [
  { depth: 0, label: "Country" },
  { depth: 1, label: "Regions" },
  { depth: 2, label: "States" },
  { depth: STORE_DEPTH, label: "Stores" },
];

/** What the API works out of each parent's children: their depth. */
export const CHILD_DEPTH: readonly ShowcaseDatasetFigure[] = [{ field: "depth", aggregation: "max" }];

/** What the API works out of each level's nodes: the largest gain and the largest loss. */
export const CHANGE_RANGE: readonly ShowcaseDatasetFigure[] = [
  { field: "profitChange", aggregation: "max" },
  { field: "profitChange", aggregation: "min" },
];

/**
 * Every node that has children, by id, with its depth: the API's groups of the nodes by their parent, each one level
 * above its children. A group without the figure is taken for the country's.
 */
export function parentDepthsOf(groups: ReadonlyMap<string, ShowcaseGroupFigures>): ReadonlyMap<string, number> {
  return new Map([...groups].map(([id, { figures }]): [string, number] => [id, (figures.get("depth:max") ?? 1) - 1]));
}

/** The rows open when the tree shows every level above `depth`: each parent shallower than it. */
export function expandedTo(parents: ReadonlyMap<string, number>, depth: number): Record<string, boolean> {
  return Object.fromEntries([...parents].flatMap(([id, at]): [string, boolean][] => (at < depth ? [[id, true]] : [])));
}

/**
 * The level the open rows show exactly, or `null` when a row was opened or closed by hand. "Expand all" opens every
 * row, the store level.
 */
export function levelOf(parents: ReadonlyMap<string, number>, expanded: GridState["expanded"]): number | null {
  if (expanded === true) return STORE_DEPTH;
  const open = new Set(Object.entries(expanded).flatMap(([id, isOpen]): string[] => (isOpen ? [id] : [])));
  const level = LEVELS.find(({ depth }): boolean => {
    const wanted = Object.keys(expandedTo(parents, depth));
    return wanted.length === open.size && wanted.every((id) => open.has(id));
  });
  return level === undefined ? null : level.depth;
}

/**
 * The largest gain or loss at each level, in ringgit, from the API's groups of the nodes by depth (sen), so a store's
 * bar is not dwarfed by the country's.
 */
export function changeScalesOf(levels: ReadonlyMap<string, ShowcaseGroupFigures>): ReadonlyMap<number, number> {
  return new Map(
    LEVELS.map(({ depth }): [number, number] => {
      const figures = levels.get(String(depth))?.figures;
      const extremes = ["profitChange:max", "profitChange:min"].map((key) => Math.abs(figures?.get(key) ?? 0) / 100);
      return [depth, Math.max(1, ...extremes)];
    }),
  );
}

/** A node's gain or loss scale: the largest at its level, or 1 for a level the tree does not have. */
export function changeScaleOf(node: RegionalStoreRow, scales: ReadonlyMap<number, number>): number {
  return scales.get(node.depth) ?? 1;
}

/** The tone of a plan-attainment bar: on plan, close to it, or well short. */
export function attainmentTone(node: RegionalStoreRow): CellTone {
  if (node.attainment >= 100) return "success";
  return node.attainment >= 90 ? "warning" : "danger";
}

/** How the gain or loss is written: compact ringgit with its sign, "+12.3K". */
const CHANGE_FORMAT: NumberFormatInput = { notation: "compact", signDisplay: "exceptZero", maximumFractionDigits: 1 };

/** Over the levels' gain-or-loss `scales`, the columns. The name holds the tree's toggle and indent. */
export function storeColumns(scales: ReadonlyMap<number, number>): DataTableColumnDef<RegionalStoreRow>[] {
  return [
    { accessorKey: "name", header: "Geography", size: 250 },
    {
      accessorKey: "revenue",
      header: "Revenue",
      size: 150,
      meta: { align: "end" },
      cell: analyticsCell(cellRenderer<RegionalStoreRow, "currency">("currency", { currency: SHOWCASE_CURRENCY })),
    },
    {
      accessorKey: "plan",
      header: "Plan",
      size: 150,
      meta: { align: "end" },
      cell: analyticsCell(cellRenderer<RegionalStoreRow, "currency">("currency", { currency: SHOWCASE_CURRENCY })),
    },
    {
      accessorKey: "attainment",
      header: "Plan attainment, %",
      size: 190,
      meta: { description: "Revenue as a share of plan; the tick marks the plan" },
      cell: analyticsCell(
        cellRenderer<RegionalStoreRow, "progress">("progress", {
          variant: "bar",
          max: 130,
          target: 100,
          toneFor: attainmentTone,
          format: { maximumFractionDigits: 1 },
        }),
      ),
    },
    {
      accessorKey: "profit",
      header: "Profit",
      size: 150,
      meta: { align: "end" },
      cell: analyticsCell(cellRenderer<RegionalStoreRow, "currency">("currency", { currency: SHOWCASE_CURRENCY })),
    },
    {
      accessorKey: "profitChangePercent",
      header: "vs last year",
      size: 130,
      meta: { align: "end", description: "Profit against last year's, in percent" },
      cell: analyticsCell(
        cellRenderer<RegionalStoreRow, "trend">("trend", { unit: "percent", percentFormat: { maximumFractionDigits: 1 } }),
      ),
    },
    {
      id: "profitChange",
      accessorFn: (node: RegionalStoreRow): number => node.profitChange / 100,
      header: "Gain or loss, RM",
      size: 200,
      meta: { description: "Profit against last year, in ringgit; the bars are scaled within each level" },
      cell: analyticsCell(
        cellRenderer<RegionalStoreRow, "bar">("bar", {
          variant: "diverging",
          max: 1,
          maxFor: (node: RegionalStoreRow): number => changeScaleOf(node, scales),
          tone: "success",
          format: CHANGE_FORMAT,
        }),
      ),
    },
    {
      accessorKey: "margin",
      header: "Margin",
      size: 110,
      meta: { align: "end", description: "Profit as a share of revenue" },
      cell: analyticsCell(
        cellRenderer<RegionalStoreRow, "percentage">("percentage", { format: { input: "percent", maximumFractionDigits: 1 } }),
      ),
    },
  ];
}

/** A label and its value, in a sheet's list. */
function Figure({ label, children }: { readonly label: string; readonly children: React.ReactNode }): React.JSX.Element {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-end">{children}</dd>
    </>
  );
}

/** A node's children's gains and losses, read from the API: the level under it. */
function Breakdown({
  node,
  scales,
}: {
  readonly node: RegionalStoreRow;
  readonly scales: ReadonlyMap<number, number>;
}): React.JSX.Element {
  const children = useShowcaseDatasetLevel(REGIONAL_STORE_DATASET, RegionalStoreRowSchema, node.id);
  if (children.length === 0) {
    return <p className="text-sm text-muted-foreground">{node.name} is a single store, with nothing below it.</p>;
  }
  return (
    <ul className="flex flex-col gap-2 text-sm" aria-label={`Gain or loss below ${node.name}`}>
      {children.map((child): React.JSX.Element => (
        <li key={child.id} className="grid grid-cols-[9rem_1fr] items-center gap-2">
          <span className="truncate">{child.name}</span>
          <BarCell
            row={child}
            value={child.profitChange / 100}
            config={{ variant: "diverging", max: changeScaleOf(child, scales), tone: "success", format: CHANGE_FORMAT }}
          />
        </li>
      ))}
    </ul>
  );
}

/** A node's three tabs: its plan, its profit, and its children's gains and losses. */
function StoreSheet({
  node,
  scales,
}: {
  readonly node: RegionalStoreRow;
  readonly scales: ReadonlyMap<number, number>;
}): React.JSX.Element {
  const money = { currency: SHOWCASE_CURRENCY };
  return (
    <Tabs defaultValue="plan" className="gap-4">
      <TabsList>
        <TabsTrigger value="plan">Plan</TabsTrigger>
        <TabsTrigger value="profit">Profit</TabsTrigger>
        <TabsTrigger value="breakdown">Breakdown</TabsTrigger>
      </TabsList>
      <TabsContent value="plan" className="flex flex-col gap-3">
        <dl className="grid grid-cols-2 gap-2 text-sm">
          <Figure label="Revenue">
            <CurrencyCell row={node} value={node.revenue} config={money} />
          </Figure>
          <Figure label="Plan">
            <CurrencyCell row={node} value={node.plan} config={money} />
          </Figure>
        </dl>
        <ProgressCell
          row={node}
          value={node.attainment}
          density="spacious"
          config={{ max: 130, target: 100, toneFor: attainmentTone, format: { maximumFractionDigits: 1 } }}
        />
      </TabsContent>
      <TabsContent value="profit">
        <dl className="grid grid-cols-2 gap-2 text-sm">
          <Figure label="Profit">
            <CurrencyCell row={node} value={node.profit} config={money} />
          </Figure>
          <Figure label="Last year">
            <CurrencyCell row={node} value={node.profitLastYear} config={money} />
          </Figure>
          <Figure label="Gain or loss">
            <CurrencyCell row={node} value={node.profitChange} config={{ ...money, format: { signDisplay: "exceptZero" } }} />
          </Figure>
          <Figure label="vs last year">
            <TrendCell row={node} value={node.profitChangePercent} config={{ unit: "percent" }} />
          </Figure>
          <Figure label="Margin">
            <PercentageCell row={node} value={node.margin} config={{ format: { input: "percent" } }} />
          </Figure>
        </dl>
      </TabsContent>
      <TabsContent value="breakdown">
        <React.Suspense fallback={<p className="text-sm text-muted-foreground">Loading the breakdown…</p>}>
          <Breakdown node={node} scales={scales} />
        </React.Suspense>
      </TabsContent>
    </Tabs>
  );
}

/** A node's name, for its toggle, its sheet button and the sheet's title. */
const nodeName: GridRowLabel = (row): string => row.getValue<string>("name");

/** The features, built once: the table reads its list on the first render. `scales` holds each level's scale. */
function storeFeatures(scales: { readonly current: ReadonlyMap<number, number> }): readonly DataTableFeature[] {
  return [
    expanding({ rowLabel: nodeName }),
    // TODO(#51 follow-up): quickFilters() — the region cards as quick filters, narrowing the tree to one region. Not
    // wired: the filter builder's tree is tested on top-level rows only, each kept with every sub-row, and this
    // tree's one top-level row is Malaysia, so a region condition would show all or nothing.
    sorting(),
    columnVisibility(),
    columnPinning(),
    keyboardNavigation(),
    sideSheet({
      title: nodeName,
      rowLabel: nodeName,
      render: (row): React.ReactNode =>
        withRecord(RegionalStoreRowSchema, row, (node: RegionalStoreRow): React.ReactNode => (
          <StoreSheet node={node} scales={scales.current} />
        )),
    }),
  ];
}

/** The name column pinned at the start. */
const INITIAL_STATE: Partial<GridState> = { columnPinning: { start: ["name"], end: [] } };

/**
 * Scenario 2. The region cards sit above the tree. "Show down to" opens the tree to a level; a row's toggle opens or
 * closes it alone. Sort any column: siblings sort among themselves. The button at the end of a row opens its plan,
 * profit and breakdown in a side sheet.
 */
export function DataTableScenario02Example(): React.JSX.Element {
  const source = useShowcaseDatasetSource(REGIONAL_STORE_DATASET, RegionalStoreRowSchema);
  const kpis = showcaseKpisOf(useShowcaseDatasetMeta(REGIONAL_STORE_DATASET).kpis);
  const regionKpis = React.useMemo(() => kpis.map(compactMoneyKpi), [kpis]);
  const parents = parentDepthsOf(useShowcaseDatasetGroupFigures(REGIONAL_STORE_DATASET, "parentId", CHILD_DEPTH));
  const levels = useShowcaseDatasetGroupFigures(REGIONAL_STORE_DATASET, "depth", CHANGE_RANGE);
  const scales = React.useMemo((): ReadonlyMap<number, number> => changeScalesOf(levels), [levels]);
  const columns = React.useMemo((): DataTableColumnDef<RegionalStoreRow>[] => storeColumns(scales), [scales]);
  const [expanded, setExpanded] = React.useState((): GridState["expanded"] => expandedTo(parents, 1));
  // The sheet reads the scales of the latest render; the features are built once.
  const shownScales = React.useRef(scales);
  React.useEffect((): void => {
    shownScales.current = scales;
  });
  const [features] = React.useState((): readonly DataTableFeature[] => storeFeatures(shownScales));
  const level = levelOf(parents, expanded);
  const levelId = React.useId();

  /** Opens the tree down to the level pressed. */
  const showLevel = (pressed: readonly string[]): void => {
    const [label] = pressed;
    const chosen = LEVELS.find((candidate) => candidate.label === label);
    if (chosen !== undefined) setExpanded(expandedTo(parents, chosen.depth));
  };

  return (
    <div className="flex w-full flex-col gap-3">
      <ScenarioKpiBand label="Revenue against plan, by region" kpis={regionKpis} />
      <div className="flex flex-wrap items-center gap-2">
        <span id={levelId} className="text-sm text-muted-foreground">
          Show down to
        </span>
        <ToggleGroup
          aria-labelledby={levelId}
          variant="outline"
          size="sm"
          spacing={0}
          value={LEVELS.filter(({ depth }) => depth === level).map(({ label }) => label)}
          onValueChange={showLevel}
        >
          {LEVELS.map(({ label }): React.JSX.Element => (
            <ToggleGroupItem key={label} value={label}>
              {label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>
      <DataTable
        source={source}
        columns={columns}
        getRowId={(node: RegionalStoreRow): string => node.id}
        aria-label="Store profit and loss by geography"
        features={features}
        initialState={INITIAL_STATE}
        expanded={expanded}
        onExpandedChange={setExpanded}
      />
    </div>
  );
}
