// ReUI Advanced scenario 2, Regional Store P&L (PRESETS.md §2): a geography tree, Malaysia → region → state → store,
// with revenue against plan, profit against last year and the gain or loss, and a card per region above it. A "show
// down to" control opens the tree to one level; each row still opens and closes on its own. A side sheet opens any
// node on three tabs.
//
// The plain path: tree rows (`expanding()`) are drawn only by the plain table, and every parent row already holds the
// exact sums of its children, so the roll-ups need no `aggregation()` or `totals()`. The region cards read the region
// rows, not a column sum, which over a tree would count each store at every level; so they stay put while the tree
// opens and closes.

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
  useShowcaseDatasetMeta,
  useShowcaseDatasetRowsForAnalytics,
} from "@/features/showcase/application/showcase-dataset-source";
import { showcaseKpisOf } from "@/features/showcase/utils/showcase-presentation";

import { compactMoneyKpi, ScenarioKpiBand, withRecord } from "./data-table-scenario-parts";

/** The deepest level of the tree: a store. */
const STORE_DEPTH = 3;

/** The dataset the scenario reads: the 70 nodes of the tree, on the API. */
export const REGIONAL_STORE_DATASET = "regional-store-pnl";

/** One node with its children, as the table's tree reads it. */
export interface StoreNode extends RegionalStoreRow {
  readonly children: readonly StoreNode[];
}

/**
 * The nodes as a tree, from their `parentId`s. The recursion stops at the store level, so a cycle or a deeper row in
 * the input cannot run away.
 */
export function storeTree(nodes: readonly RegionalStoreRow[]): readonly StoreNode[] {
  const byParent = new Map<string | null, RegionalStoreRow[]>();
  for (const node of nodes) {
    byParent.set(node.parentId, [...(byParent.get(node.parentId) ?? []), node]);
  }
  const build = (parentId: string | null, depth: number): StoreNode[] =>
    depth > STORE_DEPTH
      ? []
      : (byParent.get(parentId) ?? []).map((node): StoreNode => ({ ...node, children: build(node.id, depth + 1) }));
  return build(null, 0);
}

/** The levels the tree can be opened down to, shallowest first. */
export const LEVELS = [
  { depth: 0, label: "Country" },
  { depth: 1, label: "Regions" },
  { depth: 2, label: "States" },
  { depth: STORE_DEPTH, label: "Stores" },
];

/** The rows open when the tree shows every level above `depth`: each node shallower than it. */
export function expandedTo(nodes: readonly RegionalStoreRow[], depth: number): Record<string, boolean> {
  return Object.fromEntries(nodes.filter((node) => node.depth < depth).map((node): [string, boolean] => [node.id, true]));
}

/**
 * The level the open rows show exactly, or `null` when a row was opened or closed by hand. "Expand all" opens every
 * row, the store level.
 */
export function levelOf(nodes: readonly RegionalStoreRow[], expanded: GridState["expanded"]): number | null {
  if (expanded === true) return STORE_DEPTH;
  const open = new Set(Object.entries(expanded).flatMap(([id, isOpen]): string[] => (isOpen ? [id] : [])));
  const level = LEVELS.find(({ depth }): boolean => {
    const wanted = nodes.filter((node) => node.depth < depth);
    return wanted.length === open.size && wanted.every((node) => open.has(node.id));
  });
  return level === undefined ? null : level.depth;
}

/** The largest gain or loss of `nodes` at each level, in ringgit, so a store's bar is not dwarfed by the country's. */
export function changeScalesOf(nodes: readonly RegionalStoreRow[]): ReadonlyMap<number, number> {
  return new Map(
    LEVELS.map(({ depth }): [number, number] => [
      depth,
      Math.max(1, ...nodes.filter((node) => node.depth === depth).map((node) => Math.abs(node.profitChange) / 100)),
    ]),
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
export function storeColumns(scales: ReadonlyMap<number, number>): DataTableColumnDef<StoreNode>[] {
  return [
    { accessorKey: "name", header: "Geography", size: 250 },
    {
      accessorKey: "revenue",
      header: "Revenue",
      size: 150,
      meta: { align: "end" },
      cell: analyticsCell(cellRenderer<StoreNode, "currency">("currency", { currency: SHOWCASE_CURRENCY })),
    },
    {
      accessorKey: "plan",
      header: "Plan",
      size: 150,
      meta: { align: "end" },
      cell: analyticsCell(cellRenderer<StoreNode, "currency">("currency", { currency: SHOWCASE_CURRENCY })),
    },
    {
      accessorKey: "attainment",
      header: "Plan attainment, %",
      size: 190,
      meta: { description: "Revenue as a share of plan; the tick marks the plan" },
      cell: analyticsCell(
        cellRenderer<StoreNode, "progress">("progress", {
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
      cell: analyticsCell(cellRenderer<StoreNode, "currency">("currency", { currency: SHOWCASE_CURRENCY })),
    },
    {
      accessorKey: "profitChangePercent",
      header: "vs last year",
      size: 130,
      meta: { align: "end", description: "Profit against last year's, in percent" },
      cell: analyticsCell(
        cellRenderer<StoreNode, "trend">("trend", { unit: "percent", percentFormat: { maximumFractionDigits: 1 } }),
      ),
    },
    {
      id: "profitChange",
      accessorFn: (node: StoreNode): number => node.profitChange / 100,
      header: "Gain or loss, RM",
      size: 200,
      meta: { description: "Profit against last year, in ringgit; the bars are scaled within each level" },
      cell: analyticsCell(
        cellRenderer<StoreNode, "bar">("bar", {
          variant: "diverging",
          max: 1,
          maxFor: (node: StoreNode): number => changeScaleOf(node, scales),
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
        cellRenderer<StoreNode, "percentage">("percentage", { format: { input: "percent", maximumFractionDigits: 1 } }),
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

/** A node's three tabs: its plan, its profit, and its children's gains and losses. */
function StoreSheet({
  node,
  nodes,
}: {
  readonly node: RegionalStoreRow;
  readonly nodes: readonly RegionalStoreRow[];
}): React.JSX.Element {
  const children = nodes.filter((child) => child.parentId === node.id);
  const scales = changeScalesOf(nodes);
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
        {children.length === 0 ? (
          <p className="text-sm text-muted-foreground">{node.name} is a single store, with nothing below it.</p>
        ) : (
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
        )}
      </TabsContent>
    </Tabs>
  );
}

/** A node's name, for its toggle, its sheet button and the sheet's title. */
const nodeName: GridRowLabel = (row): string => row.getValue<string>("name");

/** The features, built once: the table reads its list on the first render. */
function storeFeatures(nodes: readonly RegionalStoreRow[]): readonly DataTableFeature[] {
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
          <StoreSheet node={node} nodes={nodes} />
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
  // analytics: wired by the analytics track. The the tree, its levels and the gain-or-loss scale of each level still run in the browser, over every row, until the
  // analytics track gives this table a server port.
  const nodes = useShowcaseDatasetRowsForAnalytics(REGIONAL_STORE_DATASET, RegionalStoreRowSchema);
  const kpis = showcaseKpisOf(useShowcaseDatasetMeta(REGIONAL_STORE_DATASET).kpis);
  const regionKpis = React.useMemo(() => kpis.map(compactMoneyKpi), [kpis]);
  const tree = React.useMemo((): readonly StoreNode[] => storeTree(nodes), [nodes]);
  const columns = React.useMemo((): DataTableColumnDef<StoreNode>[] => storeColumns(changeScalesOf(nodes)), [nodes]);
  const [expanded, setExpanded] = React.useState((): GridState["expanded"] => expandedTo(nodes, 1));
  const [features] = React.useState((): readonly DataTableFeature[] => storeFeatures(nodes));
  const level = levelOf(nodes, expanded);
  const levelId = React.useId();

  /** Opens the tree down to the level pressed. */
  const showLevel = (pressed: readonly string[]): void => {
    const [label] = pressed;
    const chosen = LEVELS.find((candidate) => candidate.label === label);
    if (chosen !== undefined) setExpanded(expandedTo(nodes, chosen.depth));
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
        data={tree}
        columns={columns}
        getRowId={(node: StoreNode): string => node.id}
        getSubRows={(node: StoreNode): readonly StoreNode[] => node.children}
        aria-label="Store profit and loss by geography"
        features={features}
        initialState={INITIAL_STATE}
        expanded={expanded}
        onExpandedChange={setExpanded}
      />
    </div>
  );
}
