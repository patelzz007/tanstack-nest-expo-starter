// Advanced scenario 30, Vendor SLA Scorecard (#51, PRESETS.md): six third-party logistics sites, each with an SLA in
// five areas, twelve months of attainment as a trend line and as gap-to-target bars, the latest gap, the months
// missed, service credits capped pro rata and open claims. The area sections, their subtotals, the grand total, the
// key figures and the rows flagged for a watch or a cure notice are the scorecard preset's; the credits are the
// consumer's own rule, worked out in the seeded data. The API groups, sorts and totals the rows and works the key figures
// out over them; opening a claim is a row change on the API, so the subtotals and key figures follow. Issuing a cure
// notice is the example's own note.

import { SHOWCASE_CURRENCY, type VendorSlaRow, VendorSlaRowSchema } from "@repo/contracts/showcase";
import {
  analyticsCell,
  DataTable,
  scorecardPreset,
  sorting,
  type DataTableAnalyticsState,
  type DataTableColumnDef,
  type DataTableFeature,
  type GridCommandBase,
  type GridState,
  type MeasureOptions,
  type ScorecardPresetOptions,
} from "@repo/ui/components/data-table";
import {
  cellRenderer,
  type DataTableCellAction,
  type StatusCellOption,
} from "@repo/ui/components/data-table-cells/data-table-cells";
import { toastMessage } from "@repo/ui/components/toast";
import * as React from "react";

import {
  type ShowcaseDatasetFigure,
  type ShowcaseGroupFigures,
  type ShowcaseRowChangeInput,
  useShowcaseDatasetAnalytics,
  useShowcaseDatasetFigures,
  useShowcaseDatasetGroupFigures,
  useShowcaseDatasetMeta,
  useShowcaseRowCommands,
} from "@/features/showcase/application/showcase-dataset-source";
import { type ShowcaseKpi, showcaseKpisOf } from "@/features/showcase/utils/showcase-presentation";

import { dataTableKpis, kpiFigures, kpisFromFigures } from "./data-table-scenario-kit-16-30";

/** The dataset the scorecard reads: the thirty SLA rows, on the API. */
export const VENDOR_SLA_DATASET = "vendor-sla-scorecard";

/** An SLA row's id. */
function slaId(row: VendorSlaRow): string {
  return row.id;
}

/** A claim opened against an SLA: the row, and how many claims it has open now. */
export interface OpenClaimCommand extends GridCommandBase<"open-claim"> {
  readonly rowId: string;
  readonly claimsOpen: number;
}

/** What the API is asked to change when a claim is opened: the row's open claims, whatever its version. */
export function claimChanges(command: OpenClaimCommand): readonly ShowcaseRowChangeInput[] {
  return [{ datasetId: VENDOR_SLA_DATASET, rowId: command.rowId, changes: { claimsOpen: command.claimsOpen }, version: null }];
}

/** An SLA's standing, in words and tone. */
const STATUS_OPTIONS: readonly StatusCellOption[] = [
  { value: "compliant", label: "Compliant", tone: "success" },
  { value: "watch", label: "Watch", tone: "warning" },
  { value: "cure notice", label: "Cure notice", tone: "danger" },
];

/** A trend line that ends under target is drawn in the danger tone; at or over it, in the success tone. */
export function trendTone(row: VendorSlaRow): "danger" | "success" {
  return row.gapToTarget < 0 ? "danger" : "success";
}

/** What the rows' actions do: open a claim against the vendor, or issue the cure notice the SLA has earned. */
export interface VendorSlaHandlers {
  readonly openClaim: (row: VendorSlaRow) => void;
  readonly issueNotice: (row: VendorSlaRow) => void;
  /** Whether the cure notice for this SLA has gone out already. */
  readonly noticeIssued: (row: VendorSlaRow) => boolean;
}

/** The rows' actions: a claim for any SLA, and a cure notice for one that has earned it and has none yet. */
export function vendorSlaActions(handlers: VendorSlaHandlers): DataTableCellAction<VendorSlaRow>[] {
  return [
    {
      id: "notice",
      label: "Issue cure notice",
      tone: "destructive",
      isAvailable: (row: VendorSlaRow): boolean => row.status === "cure notice" && !handlers.noticeIssued(row),
      onSelect: handlers.issueNotice,
    },
    { id: "claim", label: "Open claim", onSelect: handlers.openClaim },
  ];
}

/** A money column in ringgit. */
function moneyColumn(accessorKey: "credit" | "creditCap", header: string): DataTableColumnDef<VendorSlaRow> {
  return {
    accessorKey,
    header,
    cell: analyticsCell(cellRenderer<VendorSlaRow, "currency">("currency", { currency: SHOWCASE_CURRENCY })),
    meta: { label: header, align: "end" },
  };
}

/** The scorecard's columns, the last one the rows' actions. */
export function vendorSlaColumns(handlers: VendorSlaHandlers): DataTableColumnDef<VendorSlaRow>[] {
  return [
    {
      accessorKey: "site",
      header: "Site",
      cell: analyticsCell(
        cellRenderer<VendorSlaRow, "avatar">("avatar", {
          shape: "square",
          descriptionFor: (row: VendorSlaRow): string => row.vendor,
        }),
      ),
      meta: { label: "Site and vendor" },
    },
    {
      accessorKey: "area",
      header: "Area",
      cell: analyticsCell(cellRenderer<VendorSlaRow, "badge">("badge", { variant: "outline" })),
      meta: { label: "Area" },
    },
    {
      accessorKey: "sla",
      header: "SLA",
      cell: analyticsCell(cellRenderer<VendorSlaRow, "text">("text", {})),
      meta: { label: "SLA" },
    },
    {
      accessorKey: "target",
      header: "Target",
      cell: analyticsCell(cellRenderer<VendorSlaRow, "percentage">("percentage", {})),
      meta: { label: "Target", align: "end" },
    },
    {
      id: "twelveMonths",
      header: "The last twelve months",
      columns: [
        {
          accessorKey: "attainment",
          header: "Attainment",
          cell: analyticsCell(
            cellRenderer<VendorSlaRow, "sparkline">("sparkline", {
              points: (row: VendorSlaRow): readonly number[] => row.attainment,
              toneFor: trendTone,
              format: { maximumFractionDigits: 1 },
            }),
          ),
          enableSorting: false,
          meta: { label: "Attainment by month" },
        },
        {
          accessorKey: "gaps",
          header: "Gap to target",
          cell: analyticsCell(
            cellRenderer<VendorSlaRow, "sparkline">("sparkline", {
              variant: "bars",
              points: (row: VendorSlaRow): readonly number[] => row.gaps,
              tone: "warning",
              format: { maximumFractionDigits: 1, signDisplay: "exceptZero" },
            }),
          ),
          enableSorting: false,
          meta: { label: "Gap to target by month" },
        },
      ],
    },
    {
      accessorKey: "latest",
      header: "Latest",
      cell: analyticsCell(cellRenderer<VendorSlaRow, "percentage">("percentage", {})),
      meta: { label: "Latest attainment", align: "end" },
    },
    {
      accessorKey: "gapToTarget",
      header: "Gap, pp",
      cell: analyticsCell(
        cellRenderer<VendorSlaRow, "bar">("bar", {
          variant: "diverging",
          max: 10,
          tone: "success",
          format: { maximumFractionDigits: 1, signDisplay: "exceptZero" },
        }),
      ),
      meta: { label: "Latest gap to target, in points" },
    },
    {
      accessorKey: "monthsMissed",
      header: "Months missed",
      cell: analyticsCell(cellRenderer<VendorSlaRow, "number">("number", {})),
      meta: { label: "Months missed", align: "end" },
    },
    moneyColumn("credit", "Credit"),
    moneyColumn("creditCap", "Cap"),
    {
      accessorKey: "claimsOpen",
      header: "Claims",
      cell: analyticsCell(cellRenderer<VendorSlaRow, "number">("number", {})),
      meta: { label: "Open claims", align: "end" },
    },
    {
      accessorKey: "status",
      header: "Status",
      cell: analyticsCell(cellRenderer<VendorSlaRow, "status">("status", { options: STATUS_OPTIONS })),
      meta: { label: "Status" },
    },
    {
      id: "actions",
      header: "Actions",
      cell: analyticsCell(cellRenderer<VendorSlaRow, "action">("action", { actions: vendorSlaActions(handlers) })),
      enableSorting: false,
      meta: { label: "Actions" },
    },
  ];
}

/** A row on a cure notice is tinted danger, one on watch warning; a latest gap under target is written strong in danger. */
const RULES: ScorecardPresetOptions["rules"] = [
  {
    id: "cure-notice",
    priority: 0,
    scope: "row",
    columnId: "status",
    condition: { kind: "text", operator: "equals", value: "cure notice" },
    style: { tone: "danger", surface: "soft" },
  },
  {
    id: "watch",
    priority: 1,
    scope: "row",
    columnId: "status",
    condition: { kind: "text", operator: "equals", value: "watch" },
    style: { tone: "warning", surface: "soft" },
  },
  {
    id: "below-target",
    priority: 0,
    columnId: "gapToTarget",
    condition: { kind: "threshold", operator: "lt", value: 0 },
    style: { tone: "danger", weight: "strong" },
  },
];

/** A money measure summed over an area. */
function moneySum(column: string): MeasureOptions {
  return { column, kind: "money", currency: SHOWCASE_CURRENCY, aggregations: ["sum"] };
}

/**
 * An area per section, with its average attainment, months missed, credits and claims in the section's header row,
 * the grand total under the scorecard, the key figures above, and the watch and cure-notice rows tinted.
 */
const FEATURES: readonly DataTableFeature[] = [
  sorting(),
  ...scorecardPreset({
    grouping: { columns: ["area", "site", "status"] },
    measures: [
      { column: "latest", aggregations: ["average"], format: { type: "percentage", maximumFractionDigits: 1 } },
      { column: "monthsMissed", aggregations: ["sum"], format: { type: "number" } },
      moneySum("credit"),
      moneySum("creditCap"),
      { column: "claimsOpen", aggregations: ["sum"], format: { type: "number" } },
    ],
    rules: RULES,
  }),
];

/** Inside an area, the SLAs furthest under target first. */
const INITIAL_STATE: Partial<GridState> = { sorting: [{ id: "gapToTarget", desc: false }] };

/** One section per area. */
const INITIAL_ANALYTICS: Partial<DataTableAnalyticsState> = { grouping: [{ column: "area" }] };

/** No measure: the SLAs are grouped by standing only for each group's count, the cure notices among them. */
const NO_FIGURES: readonly ShowcaseDatasetFigure[] = [];

/**
 * The key figures, each from the API over the SLAs as they are now: the credits, claims and attainment the dataset
 * rolls up, and the SLAs that earned a cure notice (none when no group holds them).
 */
export function vendorKpis(
  kpis: readonly ShowcaseKpi[],
  figures: ReadonlyMap<string, number>,
  standings: ReadonlyMap<string, ShowcaseGroupFigures>,
): ShowcaseKpi[] {
  const notices = standings.get("cure notice")?.rowCount ?? 0;
  return kpisFromFigures(kpis, figures).map((kpi: ShowcaseKpi): ShowcaseKpi =>
    kpi.id === "cureNotices" ? { ...kpi, value: { ...kpi.value, current: notices } } : kpi,
  );
}

/** The key figures of the SLAs, worked out by the API; they follow every claim opened. */
function useVendorKpis(kpis: readonly ShowcaseKpi[]): ShowcaseKpi[] {
  const figures = useShowcaseDatasetFigures(VENDOR_SLA_DATASET, kpiFigures(kpis));
  const standings = useShowcaseDatasetGroupFigures(VENDOR_SLA_DATASET, "status", NO_FIGURES);
  return vendorKpis(kpis, figures, standings);
}

/** The scorecard under its key figures; its actions open claims and issue cure notices. */
export function DataTableScenario30Example(): React.JSX.Element {
  const slas = useShowcaseDatasetAnalytics(VENDOR_SLA_DATASET, VendorSlaRowSchema);
  const kpis = useVendorKpis(showcaseKpisOf(useShowcaseDatasetMeta(VENDOR_SLA_DATASET).kpis));
  const claimsPort = useShowcaseRowCommands(claimChanges);
  const [notices, setNotices] = React.useState<ReadonlySet<string>>(new Set());
  const [lastAction, setLastAction] = React.useState("");

  const columns = React.useMemo(
    (): DataTableColumnDef<VendorSlaRow>[] =>
      vendorSlaColumns({
        noticeIssued: (row: VendorSlaRow): boolean => notices.has(row.id),
        issueNotice: (row: VendorSlaRow): void => {
          setNotices((previous) => new Set([...previous, row.id]));
          const message = `Cure notice issued to ${row.vendor} for ${row.area.toLowerCase()} at ${row.site}.`;
          setLastAction(message);
          toastMessage.warning({ title: "Cure notice issued", description: message });
        },
        openClaim: (row: VendorSlaRow): void => {
          const claimsOpen = row.claimsOpen + 1;
          void claimsPort.execute({ type: "open-claim", commandId: crypto.randomUUID(), rowId: row.id, claimsOpen }, {});
          const message = `Claim opened against ${row.vendor} for ${row.area.toLowerCase()} at ${row.site}.`;
          setLastAction(message);
          toastMessage.info({ title: "Claim opened", description: message });
        },
      }),
    [notices, claimsPort],
  );

  return (
    <div className="flex w-full min-w-0 flex-col gap-2">
      <DataTable
        analyticsSource={slas}
        columns={columns}
        getRowId={slaId}
        features={FEATURES}
        initialState={INITIAL_STATE}
        initialAnalyticsState={INITIAL_ANALYTICS}
        kpis={dataTableKpis(kpis)}
        aria-label="Vendor SLA scorecard"
      />
      <p role="status" className="min-h-5 text-sm text-muted-foreground">
        {lastAction}
      </p>
    </div>
  );
}
