// ReUI Advanced scenario 8, Product KPI Grid (PRESETS.md §8): 29 products with a picture tile, revenue, margin and
// discount measured against three guardrails the viewer sets with sliders, a 12-week revenue trend with its change,
// a 26-week promotion calendar, a status segment, presence in ten markets and a decision, picked in its cell or from
// the row's menu, with Undo. Ten, 25 or 50 products a page; a side sheet opens one product. The status segments above the grid show one status at a time.
//
// The plain path, not `scorecardPreset()`: the scenario pages, pins the product, opens a side sheet and decides through
// a row menu, none of which the analytics view draws. Its conditional formatting is the renderers' per-row tones,
// driven by the guardrails (consumer state), so the columns are rebuilt when a slider moves. The band of key figures
// is drawn by the example rather than by `serverKpiBand`: its "Outside guardrails" tile follows the sliders, which a
// feature list read once cannot see. It rolls up every product, whichever status segment is pressed. The segments are
// quick-filter presets over the filter builder's tree, which `quickFilters()` needs.
//
// Everything runs on the API: it filters, sorts and pages the products, sums the band's revenue and margin, and counts
// the products outside the guardrails through a filter the sliders build (revenue below, margin below or discount
// above). A decision, from the menu or its cell, is a change of the product's row; Undo writes the earlier one back.
// Three columns do not sort, as no stored field holds what they show: the guardrails a product breaks (the viewer's
// sliders decide), its promotion weeks and its market presence (lists, whose counts and totals no query names).

import type { GridFilterCondition, GridMatch, GridSort } from "@repo/contracts";
import {
  PRODUCT_KPI_GUARDRAILS,
  PRODUCT_KPI_MARKETS,
  PRODUCT_KPI_PROMO_WEEKS,
  type ProductKpiRow,
  ProductKpiRowSchema,
  SHOWCASE_CURRENCY,
} from "@repo/contracts/showcase";
import type { CellTone, GridCellEditCommand } from "@repo/ui-kit-logic";
import type { BadgeVariant } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import {
  analyticsCell,
  columnPinning,
  columnVisibility,
  DataTable,
  editing,
  filterBuilder,
  filtering,
  keyboardNavigation,
  pagination,
  quickFilters,
  rowActions,
  sideSheet,
  sorting,
  type DataTableColumnDef,
  type DataTableFeature,
  type GridCommandBase,
  type GridCommandPort,
  type GridState,
  type RowAction,
} from "@repo/ui/components/data-table";
import {
  cellEditor,
  cellRenderer,
  CurrencyCell,
  SparklineCell,
  StripCell,
  type CellChip,
  type StatusCellOption,
  type StripTile,
} from "@repo/ui/components/data-table-cells/data-table-cells";
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@repo/ui/components/popover";
import { Slider } from "@repo/ui/components/slider";
import * as React from "react";

import {
  figureKey,
  type ShowcaseDatasetFigure,
  type ShowcaseRowWrite,
  useShowcaseDatasetFigures,
  useShowcaseDatasetMeta,
  useShowcaseDatasetSource,
  useShowcaseRowCommands,
} from "@/features/showcase/application/showcase-dataset-source";
import { useOrderedShowcaseSource } from "@/features/showcase/application/showcase-ordered-source";
import { type ShowcaseKpi, showcaseKpisOf } from "@/features/showcase/utils/showcase-presentation";

import { kpiFigures, kpisFromFigures } from "./data-table-scenario-kit-16-30";
import { choicePresets, recordOf, ScenarioKpiBand, withRecord } from "./data-table-scenario-parts";

/** The dataset the scenario reads: the 29 products, on the API. */
export const PRODUCT_KPI_DATASET = "product-kpi-grid";

/** The three guardrails: revenue at least (in sen), margin at least and discount at most (in percent). */
export interface Guardrails {
  readonly minRevenue: number;
  readonly minMargin: number;
  readonly maxDiscount: number;
}

/** A product's decision. */
export type Decision = ProductKpiRow["decision"];

/** The statuses and their tones. */
const STATUSES: readonly StatusCellOption[] = [
  { value: "scale", label: "Scale", tone: "success" },
  { value: "maintain", label: "Maintain", tone: "info" },
  { value: "fix", label: "Fix", tone: "warning" },
  { value: "exit", label: "Exit", tone: "danger" },
];

/** The statuses as the filter builder and the status segments offer them. */
const STATUS_OPTIONS = STATUSES.map(({ value, label }) => ({ value, label }));

/** Money in whole ringgit, for the revenue slider. */
const RINGGIT = new Intl.NumberFormat("en-MY", { style: "currency", currency: SHOWCASE_CURRENCY, maximumFractionDigits: 0 });

/** The sen in a ringgit. */
const SEN = 100;

/** The guardrails a product breaks, in the order of the sliders. */
export function breachesOf(product: ProductKpiRow, guardrails: Guardrails): readonly CellChip[] {
  const breaches: CellChip[] = [];
  if (product.revenue < guardrails.minRevenue) breaches.push({ label: "Revenue low", variant: "destructive" });
  if (product.margin < guardrails.minMargin) breaches.push({ label: "Margin low", variant: "destructive" });
  if (product.discount > guardrails.maxDiscount) breaches.push({ label: "Discount high", variant: "destructive" });
  return breaches;
}

/** A guardrail's tone: green inside it, red outside. */
function guardTone(inside: boolean): CellTone {
  return inside ? "success" : "danger";
}

/** The tone of a product's 12-week trend: red under the revenue guardrail, blue otherwise. */
export function trendTone(product: ProductKpiRow, guardrails: Guardrails): CellTone {
  return product.revenue < guardrails.minRevenue ? "danger" : "info";
}

/** A promotion calendar's tiles: a solid tile for a week on promotion, an outline for a week without. */
export function promotionTiles(product: ProductKpiRow): readonly StripTile[] {
  return product.promoWeeks.map((week): StripTile =>
    week === 1 ? { label: "Promotion", tone: "info", fill: "solid" } : { label: "No promotion", tone: "muted", fill: "outline" },
  );
}

/** The words of a decision. */
export function decisionLabel(decision: Decision): string {
  switch (decision) {
    case "undecided":
      return "Undecided";
    case "keep":
      return "Keep";
    case "promote":
      return "Promote";
    case "reprice":
      return "Reprice";
    case "delist":
      return "Delist";
  }
}

/** The badge a decision wears. */
export function decisionVariant(decision: Decision): BadgeVariant {
  switch (decision) {
    case "undecided":
      return "outline";
    case "keep":
      return "secondary";
    case "promote":
      return "success";
    case "reprice":
      return "warning";
    case "delist":
      return "destructive";
  }
}

/** The columns, with the guardrails' tones: rebuilt when a slider moves. */
export function productColumns(guardrails: Guardrails): readonly DataTableColumnDef<ProductKpiRow>[] {
  return [
    {
      id: "picture",
      accessorFn: (product: ProductKpiRow): string => product.name,
      header: "Picture",
      size: 84,
      enableSorting: false,
      cell: analyticsCell(
        cellRenderer<ProductKpiRow, "avatar">("avatar", {
          imageFor: (product: ProductKpiRow): string | null => product.image,
          shape: "square",
          showName: false,
        }),
      ),
    },
    { accessorKey: "name", header: "Product", size: 210 },
    {
      accessorKey: "category",
      header: "Category",
      size: 140,
      cell: analyticsCell(cellRenderer<ProductKpiRow, "badge">("badge", { variant: "outline" })),
    },
    {
      accessorKey: "status",
      header: "Status",
      size: 120,
      cell: analyticsCell(cellRenderer<ProductKpiRow, "status">("status", { options: STATUSES })),
    },
    {
      accessorKey: "revenue",
      header: "Revenue",
      size: 140,
      meta: { align: "end", description: "Revenue over the last 12 weeks" },
      cell: analyticsCell(cellRenderer<ProductKpiRow, "currency">("currency", { currency: SHOWCASE_CURRENCY })),
    },
    {
      id: "weeklyRevenue",
      accessorFn: (product: ProductKpiRow): number => product.revenue,
      header: "12 weeks",
      size: 150,
      meta: { description: "Weekly revenue, red when the 12 weeks are under the revenue guardrail; sorts by revenue" },
      cell: analyticsCell(
        cellRenderer<ProductKpiRow, "sparkline">("sparkline", {
          variant: "line",
          points: (product: ProductKpiRow): readonly number[] => product.weeklyRevenue.map((week): number => week / SEN),
          toneFor: (product: ProductKpiRow): CellTone => trendTone(product, guardrails),
        }),
      ),
    },
    {
      accessorKey: "revenueChange",
      header: "Change",
      size: 130,
      meta: { align: "end", description: "The last week's revenue against the first week's" },
      cell: analyticsCell(
        cellRenderer<ProductKpiRow, "trend">("trend", { unit: "percent", percentFormat: { maximumFractionDigits: 1 } }),
      ),
    },
    {
      accessorKey: "margin",
      header: "Margin, %",
      size: 170,
      meta: { description: "Gross margin, against the margin guardrail (the tick)" },
      cell: analyticsCell(
        cellRenderer<ProductKpiRow, "bar">("bar", {
          variant: "bullet",
          max: 60,
          target: guardrails.minMargin,
          toneFor: (product: ProductKpiRow): CellTone => guardTone(product.margin >= guardrails.minMargin),
          format: { maximumFractionDigits: 1 },
        }),
      ),
    },
    {
      accessorKey: "discount",
      header: "Discount, %",
      size: 170,
      meta: { description: "Average discount, against the discount guardrail (the tick)" },
      cell: analyticsCell(
        cellRenderer<ProductKpiRow, "bar">("bar", {
          variant: "bullet",
          max: 40,
          target: guardrails.maxDiscount,
          toneFor: (product: ProductKpiRow): CellTone => guardTone(product.discount <= guardrails.maxDiscount),
          format: { maximumFractionDigits: 1 },
        }),
      ),
    },
    {
      id: "guardrails",
      accessorFn: (product: ProductKpiRow): number => breachesOf(product, guardrails).length,
      enableSorting: false,
      header: "Guardrails",
      size: 250,
      meta: { description: "The guardrails a product breaks" },
      cell: analyticsCell(
        cellRenderer<ProductKpiRow, "chips">("chips", {
          chips: (product: ProductKpiRow): readonly CellChip[] => {
            const breaches = breachesOf(product, guardrails);
            return breaches.length === 0 ? [{ label: "Within", variant: "success" }] : breaches;
          },
          maxVisible: 3,
        }),
      ),
    },
    {
      id: "promoWeeks",
      accessorFn: (product: ProductKpiRow): number => product.promoWeeks.filter((week): boolean => week === 1).length,
      enableSorting: false,
      header: "Promotions, 26 weeks",
      size: 220,
      meta: { description: "Weeks on promotion over the next 26 weeks; sorts by how many" },
      cell: analyticsCell(cellRenderer<ProductKpiRow, "strip">("strip", { tiles: promotionTiles })),
    },
    {
      id: "marketPresence",
      accessorFn: (product: ProductKpiRow): number => product.marketPresence.reduce((sum, level): number => sum + level, 0),
      enableSorting: false,
      header: "Markets",
      size: 130,
      meta: { description: `Presence in ten markets (${PRODUCT_KPI_MARKETS.join(", ")}), none to strong` },
      cell: analyticsCell(
        cellRenderer<ProductKpiRow, "sparkline">("sparkline", {
          variant: "dot-matrix",
          points: (product: ProductKpiRow): readonly number[] => product.marketPresence,
          rows: 2,
          min: 0,
          max: 3,
        }),
      ),
    },
    {
      accessorKey: "decision",
      header: "Decision",
      size: 120,
      meta: { editor: cellEditor("select", { options: DECISION_OPTIONS }) },
      cell: analyticsCell(
        cellRenderer<ProductKpiRow, "badge">("badge", {
          labelFor: (product: ProductKpiRow): string => decisionLabel(product.decision),
          variantFor: (product: ProductKpiRow): BadgeVariant => decisionVariant(product.decision),
        }),
      ),
    },
  ];
}

/** The picture and product pinned at the start, highest revenue first. */
const INITIAL_STATE: Partial<GridState> = {
  columnPinning: { start: ["picture", "name"], end: [] },
  sorting: [{ id: "revenue", desc: true }],
};

/** A product's row outside the guardrails: revenue below, margin below or discount above, as one OR filter. */
export function outsideGuardrails(guardrails: Guardrails): GridMatch {
  const conditions: GridFilterCondition[] = [
    { kind: "condition", field: "revenue", operator: "lt", value: guardrails.minRevenue },
    { kind: "condition", field: "margin", operator: "lt", value: guardrails.minMargin },
    { kind: "condition", field: "discount", operator: "gt", value: guardrails.maxDiscount },
  ];
  return { filter: { kind: "group", combinator: "or", children: conditions }, search: "" };
}

/** The figure of the products outside the guardrails: a count of their ids. */
const OUTSIDE_FIGURE: ShowcaseDatasetFigure = { field: "id", aggregation: "count" };

/**
 * The band's figures: the dataset's `kpis` read from the figures the API worked out over every product, with the
 * margin target and the count outside the guardrails (`outside`, the figures over that filter) following the sliders.
 */
export function productKpis(
  kpis: readonly ShowcaseKpi[],
  figures: ReadonlyMap<string, number>,
  outside: ReadonlyMap<string, number>,
  guardrails: Guardrails,
): readonly ShowcaseKpi[] {
  const count = outside.get(figureKey(OUTSIDE_FIGURE)) ?? 0;
  return kpisFromFigures(kpis, figures).map((kpi): ShowcaseKpi => {
    if (kpi.id === "breaches") return { ...kpi, value: { ...kpi.value, current: count } };
    if (kpi.id === "margin") return { ...kpi, value: { ...kpi.value, target: guardrails.minMargin } };
    return kpi;
  });
}

/** The band of key figures of every product, worked out by the API. */
function ProductKpiBand({
  kpis,
  guardrails,
}: {
  readonly kpis: readonly ShowcaseKpi[];
  readonly guardrails: Guardrails;
}): React.JSX.Element {
  const figures = useShowcaseDatasetFigures(PRODUCT_KPI_DATASET, kpiFigures(kpis));
  const outside = useShowcaseDatasetFigures(PRODUCT_KPI_DATASET, [OUTSIDE_FIGURE], outsideGuardrails(guardrails));
  const shown = productKpis(kpis, figures, outside, guardrails);
  return <ScenarioKpiBand kpis={shown} label="Key figures of every product" />;
}

/** What a slider or Reset does to the guardrails. */
export type GuardrailChange =
  | { readonly kind: "guardrails"; readonly guardrails: Partial<Guardrails> }
  | { readonly kind: "reset" };

/** The guardrails after one change. */
export function guardrailsAfter(guardrails: Guardrails, change: GuardrailChange): Guardrails {
  return change.kind === "reset" ? PRODUCT_KPI_GUARDRAILS : { ...guardrails, ...change.guardrails };
}

/**
 * The sort the API runs: the 12-week trend sorts by the revenue behind it, so a sort by it is a sort by revenue (once,
 * when revenue is sorted as well).
 */
export function trendSorting(sorts: readonly GridSort[]): readonly GridSort[] {
  const named = sorts.map((sort: GridSort): GridSort => (sort.field === "weeklyRevenue" ? { ...sort, field: "revenue" } : sort));
  return named.filter((sort: GridSort, at: number): boolean => named.findIndex(({ field }) => field === sort.field) === at);
}

/** A product's decision, set by the menu or Undo. */
export interface DecideProductCommand extends GridCommandBase<"decide-product"> {
  readonly rowId: string;
  readonly decision: Decision;
}

/** What the products' command port carries: a decision picked in its cell, or set by the menu or Undo. */
export type ProductCommand = GridCellEditCommand | DecideProductCommand;

/** The change of a product's decision, or `null` for an edit of any other cell or a value that is no decision. */
export function productWrites(command: ProductCommand): readonly ShowcaseRowWrite[] | null {
  const datasetId = PRODUCT_KPI_DATASET;
  if (command.type === "decide-product") {
    return [{ datasetId, rowId: command.rowId, changes: { decision: command.decision }, version: null }];
  }
  const decision = ProductKpiRowSchema.shape.decision.safeParse(command.value);
  if (command.columnId !== "decision" || !decision.success) return null;
  return [{ datasetId, rowId: command.rowId, columnId: "decision", changes: { decision: decision.data }, version: null }];
}

/** The last decision the menu set, for the Undo notice: the product, and its decision before and after. */
export interface LastDecision {
  readonly id: string;
  readonly name: string;
  readonly before: Decision;
  readonly after: Decision;
}

/** The decisions a row's menu offers; each is hidden on a product that already has it. */
const DECISIONS: readonly Decision[] = ["keep", "promote", "reprice", "delist"];

/** The decisions the decision cell offers. */
const DECISION_OPTIONS = DECISIONS.map((decision) => ({ value: decision, label: decisionLabel(decision) }));

/** Runs `act` on a grid row's product; a row that holds something else is left. */
export function withProduct<TOriginal>(row: { readonly original: TOriginal }, act: (product: ProductKpiRow) => void): void {
  const product = recordOf(ProductKpiRowSchema, row);
  if (product !== null) act(product);
}

/** Sets a product's decision on the API, and tells `onDecided` once it is set. */
export async function decideProduct(
  port: GridCommandPort<ProductCommand>,
  product: ProductKpiRow,
  decision: Decision,
  onDecided: (last: LastDecision) => void,
): Promise<void> {
  const result = await port.execute({ type: "decide-product", commandId: crypto.randomUUID(), rowId: product.id, decision }, {});
  if (result.kind === "applied") onDecided({ id: product.id, name: product.name, before: product.decision, after: decision });
}

/** The row actions: one per decision, each set on the API with the product's earlier decision kept for Undo. */
function productActions(port: GridCommandPort<ProductCommand>, onDecided: (last: LastDecision) => void): readonly RowAction[] {
  return DECISIONS.map((decision): RowAction => ({
    id: decision,
    label: decisionLabel(decision),
    destructive: decision === "delist",
    visible: (row): boolean => row.getValue<string>("decision") !== decision,
    onSelect: (row): void => {
      withProduct(row, (product: ProductKpiRow): void => {
        void decideProduct(port, product, decision, onDecided);
      });
    },
  }));
}

/** A product in the side sheet: its figures, its 12 weeks, its promotions and its markets. */
export function ProductSheet({ product }: { readonly product: ProductKpiRow }): React.JSX.Element {
  return (
    <div className="flex flex-col gap-4 text-sm">
      <dl className="grid grid-cols-2 gap-2">
        <dt className="text-muted-foreground">SKU</dt>
        <dd>{product.sku}</dd>
        <dt className="text-muted-foreground">Category</dt>
        <dd>{product.category}</dd>
        <dt className="text-muted-foreground">Revenue, 12 weeks</dt>
        <dd>
          <CurrencyCell row={product} value={product.revenue} config={{ currency: SHOWCASE_CURRENCY }} />
        </dd>
        <dt className="text-muted-foreground">Decision</dt>
        <dd>{decisionLabel(product.decision)}</dd>
      </dl>
      <section className="flex flex-col gap-2" aria-label="Weekly revenue">
        <h3 className="font-medium">Weekly revenue, RM</h3>
        <SparklineCell
          row={product}
          value={null}
          density="spacious"
          config={{
            variant: "area",
            points: (row: ProductKpiRow): readonly number[] => row.weeklyRevenue.map((week): number => week / SEN),
          }}
        />
      </section>
      <section className="flex flex-col gap-2" aria-label="Promotions">
        <h3 className="font-medium">Promotions, next {String(PRODUCT_KPI_PROMO_WEEKS)} weeks</h3>
        <StripCell row={product} value={null} config={{ tiles: promotionTiles }} />
      </section>
      <section className="flex flex-col gap-2" aria-label="Markets">
        <h3 className="font-medium">Markets</h3>
        <ul className="grid grid-cols-5 gap-2">
          {PRODUCT_KPI_MARKETS.map((market, index): React.JSX.Element => (
            <li key={market} className="flex flex-col items-center rounded-md border px-2 py-1">
              <span className="font-medium">{market}</span>
              <span className="text-xs text-muted-foreground">{presenceLabel(product.marketPresence.at(index))}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

/** The words of a market's presence level, 0 to 3; a market with no level has none. */
export function presenceLabel(level: number | undefined): string {
  if (level === 3) return "Strong";
  if (level === 2) return "Steady";
  return level === 1 ? "Light" : "None";
}

/** The first number a slider reports. */
function firstOf(value: number | readonly number[]): number {
  const [first = 0] = [value].flat();
  return first;
}

/** One guardrail's slider, with its label and its value written out. */
function GuardrailSlider({
  label,
  value,
  text,
  min,
  max,
  step,
  onChange,
}: {
  readonly label: string;
  readonly value: number;
  readonly text: string;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly onChange: (value: number) => void;
}): React.JSX.Element {
  const labelId = React.useId();
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <span id={labelId} className="text-sm font-medium">
          {label}
        </span>
        <span className="text-sm text-muted-foreground tabular-nums">{text}</span>
      </div>
      <Slider
        aria-labelledby={labelId}
        value={value}
        min={min}
        max={max}
        step={step}
        onValueChange={(next: number | readonly number[]): void => onChange(firstOf(next))}
      />
    </div>
  );
}

/** The three guardrail sliders in a popover, and Reset. */
function GuardrailsPopover({
  guardrails,
  dispatch,
}: {
  readonly guardrails: Guardrails;
  readonly dispatch: (change: GuardrailChange) => void;
}): React.JSX.Element {
  return (
    <Popover>
      <PopoverTrigger render={<Button variant="outline" size="sm" />}>Guardrails</PopoverTrigger>
      <PopoverContent align="start" className="flex w-80 flex-col gap-4">
        <PopoverHeader>
          <PopoverTitle>Guardrails</PopoverTitle>
          <PopoverDescription>Products outside any of these are tinted red and counted in the band.</PopoverDescription>
        </PopoverHeader>
        <GuardrailSlider
          label="Revenue at least"
          value={guardrails.minRevenue / SEN}
          text={RINGGIT.format(guardrails.minRevenue / SEN)}
          min={0}
          max={150_000}
          step={5_000}
          onChange={(value): void => dispatch({ kind: "guardrails", guardrails: { minRevenue: value * SEN } })}
        />
        <GuardrailSlider
          label="Margin at least"
          value={guardrails.minMargin}
          text={`${String(guardrails.minMargin)} %`}
          min={0}
          max={60}
          step={1}
          onChange={(value): void => dispatch({ kind: "guardrails", guardrails: { minMargin: value } })}
        />
        <GuardrailSlider
          label="Discount at most"
          value={guardrails.maxDiscount}
          text={`${String(guardrails.maxDiscount)} %`}
          min={0}
          max={40}
          step={1}
          onChange={(value): void => dispatch({ kind: "guardrails", guardrails: { maxDiscount: value } })}
        />
        <Button variant="ghost" size="sm" className="self-end" onClick={(): void => dispatch({ kind: "reset" })}>
          Reset
        </Button>
      </PopoverContent>
    </Popover>
  );
}

/** The features, built once: the table reads its list on the first render. */
function productFeatures(
  port: GridCommandPort<ProductCommand>,
  onDecided: (last: LastDecision) => void,
): readonly DataTableFeature[] {
  return [
    filtering(),
    filterBuilder({ columns: { status: { kind: "enum", options: STATUS_OPTIONS }, category: { kind: "text" } } }),
    quickFilters({ presets: choicePresets("status", STATUS_OPTIONS), labels: { presets: "Status segment" } }),
    sorting(),
    columnVisibility(),
    columnPinning(),
    keyboardNavigation(),
    pagination({ pageSizes: [10, 25, 50] }),
    rowActions({
      actions: productActions(port, onDecided),
      rowLabel: (row): string => row.getValue<string>("name"),
    }),
    // The decision picks in its cell too, a change of the row on the API; the toolbar's Undo edit and Redo edit step
    // through the cell's picks, and the notice's Undo takes back the menu's last decision.
    editing({
      port,
      rowLabel: (row): string => row.getValue<string>("name"),
      labels: { undo: "Undo edit", redo: "Redo edit" },
    }),
    // TODO(#51 engine): one history over the menu's and the cell's decisions, in place of the two Undos.
    sideSheet({
      title: (row): string => row.getValue<string>("name"),
      rowLabel: (row): string => row.getValue<string>("name"),
      render: (row): React.ReactNode =>
        withRecord(ProductKpiRowSchema, row, (product: ProductKpiRow): React.ReactNode => <ProductSheet product={product} />),
    }),
  ];
}

/**
 * Scenario 8. Move the guardrails to see which products fall outside: the bullets, the trend and the Guardrails chips
 * turn red, and the band counts them. Scale, Maintain, Fix and Exit show one status at a time. Each row's menu sets a
 * decision, with Undo; the button at the end of a row opens the product.
 */
export function DataTableScenario08Example(): React.JSX.Element {
  const source = useOrderedShowcaseSource(useShowcaseDatasetSource(PRODUCT_KPI_DATASET, ProductKpiRowSchema), trendSorting);
  const kpis = showcaseKpisOf(useShowcaseDatasetMeta(PRODUCT_KPI_DATASET).kpis);
  const [guardrails, dispatch] = React.useReducer(guardrailsAfter, PRODUCT_KPI_GUARDRAILS);
  const [lastDecision, setLastDecision] = React.useState<LastDecision | null>(null);
  const port = useShowcaseRowCommands(productWrites);
  const [features] = React.useState((): readonly DataTableFeature[] => productFeatures(port, setLastDecision));
  const columns = React.useMemo(() => productColumns(guardrails), [guardrails]);
  /** Writes the product's earlier decision back on the API, and drops the notice. */
  const undo = (last: LastDecision): void => {
    setLastDecision(null);
    void port.execute({ type: "decide-product", commandId: crypto.randomUUID(), rowId: last.id, decision: last.before }, {});
  };

  return (
    <div className="flex w-full flex-col gap-3">
      <ProductKpiBand kpis={kpis} guardrails={guardrails} />
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <GuardrailsPopover guardrails={guardrails} dispatch={dispatch} />
        <span className="text-muted-foreground">
          Revenue at least {RINGGIT.format(guardrails.minRevenue / SEN)} · margin at least {String(guardrails.minMargin)} % ·
          discount at most {String(guardrails.maxDiscount)} %
        </span>
      </div>
      {lastDecision === null ? null : (
        <div
          role="status"
          className="flex items-center justify-between gap-2 rounded-md border bg-muted/40 px-3 py-2 text-sm"
          data-slot="scenario-undo"
        >
          <span>
            {lastDecision.name}: {decisionLabel(lastDecision.after)}.
          </span>
          <Button variant="link" size="sm" onClick={(): void => undo(lastDecision)}>
            Undo
          </Button>
        </div>
      )}
      <DataTable
        source={source}
        columns={columns}
        getRowId={(product: ProductKpiRow): string => product.id}
        aria-label="Product KPIs"
        features={features}
        initialState={INITIAL_STATE}
      />
    </div>
  );
}
