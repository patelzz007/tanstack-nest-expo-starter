// ReUI Advanced scenario 1, Ad Campaign Performance (PRESETS.md §1): a campaign grid with 30-day conversion
// sparklines, ROAS bullets against each campaign's target, new-buyer share bars and a band of key figures that rolls
// up the campaigns the search and the filter leave. The filter builder narrows them by nested AND/OR conditions on the
// channel, status, ROAS, CTR and new-buyer share, each shown as a removable chip; the Export menu writes the
// campaigns shown as CSV or Excel. A row's menu pauses, resumes, duplicates or deletes it (with Undo), and a side sheet
// opens a campaign on three tabs.
//
// Everything runs on the API: it sorts, filters, searches and pages the campaigns and sums the band's figures over the
// matches; pausing and resuming change the campaign's status, duplicating copies it (every stored field, daily figures
// too) as a draft, deleting removes it, and Undo restores it where it stood.

import type { GridMatch } from "@repo/contracts";
import { AD_CAMPAIGN_TREND_DAYS, type AdCampaignRow, AdCampaignRowSchema, SHOWCASE_CURRENCY } from "@repo/contracts/showcase";
import { Button } from "@repo/ui/components/button";
import {
  analyticsCell,
  columnPinning,
  columnVisibility,
  DataTable,
  filterBuilder,
  filterChips,
  filtering,
  globalSearch,
  keyboardNavigation,
  pagination,
  rowActions,
  sideSheet,
  sorting,
  type DataTableColumnDef,
  type DataTableFeature,
  type FilterBuilderColumn,
  type GridCommandBase,
  type GridCommandPort,
  type GridRowActionCommand,
  type GridState,
  type RowAction,
} from "@repo/ui/components/data-table";
import {
  BarCell,
  cellRenderer,
  CurrencyCell,
  SparklineCell,
  type StatusCellOption,
} from "@repo/ui/components/data-table-cells/data-table-cells";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@repo/ui/components/tabs";
import * as React from "react";

import {
  type ShowcaseRowWrite,
  useShowcaseDatasetFigures,
  useShowcaseDatasetMeta,
  useShowcaseDatasetSource,
  useShowcaseRowCommands,
} from "@/features/showcase/application/showcase-dataset-source";
import { type ShowcaseKpi, showcaseKpisOf } from "@/features/showcase/utils/showcase-presentation";

import { kpiFigures, kpisFromFigures } from "./data-table-scenario-kit-16-30";
import {
  exportingTo,
  recordOf,
  ScenarioKpiBand,
  serverKpiBand,
  withRecord,
  type ExampleExportProps,
} from "./data-table-scenario-parts";

/** The dataset the scenario reads: the 48 campaigns, on the API. */
export const AD_CAMPAIGN_DATASET = "ad-campaign-performance";

/** The campaign statuses and their tones. */
const STATUSES: readonly StatusCellOption[] = [
  { value: "active", label: "Active", tone: "success" },
  { value: "paused", label: "Paused", tone: "warning" },
  { value: "ended", label: "Ended", tone: "muted" },
  { value: "draft", label: "Draft", tone: "neutral" },
];

/** The channels a campaign runs on, as the filter builder offers them. */
const CHANNELS = ["Search", "Social", "Display", "Video", "Marketplace"].map((channel) => ({ value: channel, label: channel }));

// TODO(#51 follow-up): filterBuilder() has no money kind that reads a typed amount in ringgit against sen, so spend
// and revenue cannot be filtered on yet.
/**
 * The columns the filter builder offers. Spend and revenue are left out: they are kept in sen, and the builder compares
 * a number as typed, so "spend at least 5000" would mean RM 50.
 */
export const CAMPAIGN_FILTER_COLUMNS: Readonly<Record<string, FilterBuilderColumn>> = {
  channel: { kind: "enum", options: CHANNELS },
  status: { kind: "enum", options: STATUSES.map(({ value, label }) => ({ value, label })) },
  roas: { kind: "number" },
  ctr: { kind: "number", label: "CTR, %" },
  newBuyerShare: { kind: "number" },
};

/** The ROAS bands a bullet is drawn over: below 2 loses money after costs, 4 and up is strong. */
const ROAS_BANDS = [
  { upTo: 2, label: "Weak" },
  { upTo: 4, label: "Fair" },
  { upTo: 7, label: "Strong" },
];

/** The columns. A chart column sorts by the number its chart stands for. */
const COLUMNS: readonly DataTableColumnDef<AdCampaignRow>[] = [
  { accessorKey: "name", header: "Campaign", size: 240 },
  {
    accessorKey: "channel",
    header: "Channel",
    size: 130,
    cell: analyticsCell(cellRenderer<AdCampaignRow, "badge">("badge", { variant: "outline" })),
  },
  {
    accessorKey: "status",
    header: "Status",
    size: 120,
    cell: analyticsCell(cellRenderer<AdCampaignRow, "status">("status", { options: STATUSES })),
  },
  { accessorKey: "owner", header: "Owner", size: 190, cell: analyticsCell(cellRenderer<AdCampaignRow, "avatar">("avatar", {})) },
  {
    accessorKey: "spend",
    header: "Spend",
    size: 140,
    meta: { align: "end" },
    cell: analyticsCell(cellRenderer<AdCampaignRow, "currency">("currency", { currency: SHOWCASE_CURRENCY })),
  },
  {
    accessorKey: "revenue",
    header: "Revenue",
    size: 140,
    meta: { align: "end" },
    cell: analyticsCell(cellRenderer<AdCampaignRow, "currency">("currency", { currency: SHOWCASE_CURRENCY })),
  },
  {
    id: "dailyConversions",
    accessorFn: (row: AdCampaignRow): number => row.conversions,
    header: "Conversions, 30 days",
    size: 230,
    meta: { description: "Daily conversions over the last 30 days; sorts by the total" },
    cell: analyticsCell(
      cellRenderer<AdCampaignRow, "sparkline">("sparkline", {
        variant: "line",
        points: (row: AdCampaignRow): readonly number[] => row.dailyConversions,
      }),
    ),
  },
  {
    accessorKey: "roas",
    header: "ROAS",
    size: 190,
    meta: { description: "Revenue per ringgit spent, against the campaign's target" },
    cell: analyticsCell(
      cellRenderer<AdCampaignRow, "bar">("bar", {
        variant: "bullet",
        max: 7,
        targetFor: (row: AdCampaignRow): number => row.roasTarget,
        bands: ROAS_BANDS,
        format: { maximumFractionDigits: 2, minimumFractionDigits: 2 },
      }),
    ),
  },
  {
    accessorKey: "newBuyerShare",
    header: "New buyers, %",
    size: 160,
    cell: analyticsCell(
      cellRenderer<AdCampaignRow, "bar">("bar", { max: 100, format: { maximumFractionDigits: 1 }, tone: "success" }),
    ),
  },
  {
    accessorKey: "ctr",
    header: "CTR",
    size: 100,
    meta: { align: "end" },
    cell: analyticsCell(
      cellRenderer<AdCampaignRow, "percentage">("percentage", { format: { input: "percent", maximumFractionDigits: 2 } }),
    ),
  },
  {
    accessorKey: "costPerAcquisition",
    header: "CPA",
    size: 120,
    meta: { align: "end", description: "Cost per acquisition" },
    cell: analyticsCell(cellRenderer<AdCampaignRow, "currency">("currency", { currency: SHOWCASE_CURRENCY })),
  },
  {
    accessorKey: "startDate",
    header: "Started",
    size: 130,
    cell: analyticsCell(cellRenderer<AdCampaignRow, "date">("date", { dateOnly: true })),
  },
];

/** The campaign name pinned at the start, and the first page of 10, sorted by revenue, highest first. */
const INITIAL_STATE: Partial<GridState> = {
  columnPinning: { start: ["name"], end: [] },
  sorting: [{ id: "revenue", desc: true }],
};

/** Stretches a cell-sized chart across the sheet, keeping its shape. */
const SHEET_CHART_CLASS = "flex w-full [&_svg]:h-auto [&_svg]:w-full";

/** A titled panel in the side sheet, around one chart. */
function SheetChart({
  title,
  caption,
  children,
}: {
  readonly title: string;
  readonly caption: string;
  readonly children: React.ReactNode;
}): React.JSX.Element {
  return (
    <section aria-label={title} className="flex flex-col gap-3 rounded-lg border p-4">
      <div className="flex flex-col gap-0.5">
        <h3 className="text-sm font-medium">{title}</h3>
        <p className="text-xs text-muted-foreground">{caption}</p>
      </div>
      {children}
    </section>
  );
}

/** A campaign's three tabs: its conversions, its spend and its audiences. */
function CampaignSheet({ campaign }: { readonly campaign: AdCampaignRow }): React.JSX.Element {
  return (
    <Tabs defaultValue="conversions" className="gap-4">
      <TabsList>
        <TabsTrigger value="conversions">Conversions</TabsTrigger>
        <TabsTrigger value="spend">Spend</TabsTrigger>
        <TabsTrigger value="audiences">Audiences</TabsTrigger>
      </TabsList>
      <TabsContent value="conversions">
        <SheetChart
          title={`${campaign.conversions.toLocaleString("en-MY")} conversions`}
          caption={`Each day of the last ${String(AD_CAMPAIGN_TREND_DAYS)} days.`}
        >
          <SparklineCell
            row={campaign}
            value={null}
            density="spacious"
            className={SHEET_CHART_CLASS}
            config={{ variant: "area", points: (row: AdCampaignRow): readonly number[] => row.dailyConversions }}
          />
        </SheetChart>
      </TabsContent>
      <TabsContent value="spend" className="flex flex-col gap-4">
        <dl className="grid grid-cols-2 gap-2 rounded-lg border p-4 text-sm">
          <dt className="text-muted-foreground">Spend, 30 days</dt>
          <dd>
            <CurrencyCell row={campaign} value={campaign.spend} config={{ currency: SHOWCASE_CURRENCY }} />
          </dd>
          <dt className="text-muted-foreground">Revenue</dt>
          <dd>
            <CurrencyCell row={campaign} value={campaign.revenue} config={{ currency: SHOWCASE_CURRENCY }} />
          </dd>
        </dl>
        <SheetChart title="Spend by day" caption={`Each day of the last ${String(AD_CAMPAIGN_TREND_DAYS)} days, in ringgit.`}>
          <SparklineCell
            row={campaign}
            value={null}
            density="spacious"
            className={SHEET_CHART_CLASS}
            config={{ variant: "bars", tone: "neutral", points: (row: AdCampaignRow): readonly number[] => row.dailySpend }}
          />
        </SheetChart>
      </TabsContent>
      <TabsContent value="audiences">
        <SheetChart title="Conversions by audience" caption="Share of the campaign's conversions, in per cent.">
          <ul className="flex flex-col gap-2 text-sm">
            {campaign.audiences.map((audience): React.JSX.Element => (
              <li key={audience.segment} className="grid grid-cols-[9rem_1fr] items-center gap-2">
                <span>{audience.segment}</span>
                <BarCell row={campaign} value={audience.share} config={{ max: 100, format: { maximumFractionDigits: 1 } }} />
              </li>
            ))}
          </ul>
        </SheetChart>
      </TabsContent>
    </Tabs>
  );
}

/** A duplicate of a campaign, made by the API with every stored field, as a draft named "(copy)". */
export interface DuplicateCampaignCommand extends GridCommandBase<"duplicate-campaign"> {
  readonly rowId: string;
  readonly name: string;
}

/** A campaign to delete, or a deleted one to put back (Undo). */
export interface CampaignRowCommand extends GridCommandBase<"delete-campaign" | "restore-campaign"> {
  readonly rowId: string;
}

/** What the campaigns' command port carries: the menu's pause and resume, a duplicate, a delete and its Undo. */
export type CampaignCommand = GridRowActionCommand | DuplicateCampaignCommand | CampaignRowCommand;

/** The writes of a command on the API, or `null` for a menu action it does not know. */
export function campaignWrites(command: CampaignCommand): readonly ShowcaseRowWrite[] | null {
  const datasetId = AD_CAMPAIGN_DATASET;
  switch (command.type) {
    case "row.action":
      if (command.actionId === "pause" || command.actionId === "resume") {
        const status = command.actionId === "pause" ? "paused" : "active";
        return [{ datasetId, rowId: command.rowId, changes: { status }, version: null }];
      }
      return null;
    case "duplicate-campaign":
      return [{ kind: "copy", datasetId, rowId: command.rowId, changes: { name: `${command.name} (copy)`, status: "draft" } }];
    case "delete-campaign":
      return [{ kind: "remove", datasetId, rowId: command.rowId, version: null }];
    case "restore-campaign":
      return [{ kind: "restore", datasetId, rowId: command.rowId }];
  }
}

/** A deleted campaign, for the Undo notice. */
export interface DeletedCampaign {
  readonly rowId: string;
  readonly name: string;
}

/**
 * The row actions: pause or resume (whichever applies, to the port), and duplicate and delete, which send the
 * campaign's own command with its name; a delete that went through is told to `onDeleted`, for the Undo notice.
 */
function campaignActions(
  port: GridCommandPort<CampaignCommand>,
  onDeleted: (deleted: DeletedCampaign) => void,
): readonly RowAction[] {
  return [
    { id: "pause", label: "Pause", visible: (row): boolean => row.getValue<string>("status") === "active" },
    { id: "resume", label: "Resume", visible: (row): boolean => row.getValue<string>("status") !== "active" },
    {
      id: "duplicate",
      label: "Duplicate as draft",
      onSelect: (row): void => {
        withCampaign(row, (campaign: AdCampaignRow): void => {
          void port.execute(
            { type: "duplicate-campaign", commandId: crypto.randomUUID(), rowId: campaign.id, name: campaign.name },
            {},
          );
        });
      },
    },
    {
      id: "delete",
      label: "Delete",
      destructive: true,
      onSelect: (row): void => {
        withCampaign(row, (campaign: AdCampaignRow): void => {
          void deleteCampaign(port, campaign, onDeleted);
        });
      },
    },
  ];
}

/** Runs `act` on a grid row's campaign; a row that holds something else is left. */
export function withCampaign<TOriginal>(row: { readonly original: TOriginal }, act: (campaign: AdCampaignRow) => void): void {
  const campaign = recordOf(AdCampaignRowSchema, row);
  if (campaign !== null) act(campaign);
}

/** Deletes a campaign on the API, and tells `onDeleted` once it is gone. */
export async function deleteCampaign(
  port: GridCommandPort<CampaignCommand>,
  campaign: AdCampaignRow,
  onDeleted: (deleted: DeletedCampaign) => void,
): Promise<void> {
  const result = await port.execute({ type: "delete-campaign", commandId: crypto.randomUUID(), rowId: campaign.id }, {});
  if (result.kind === "applied") onDeleted({ rowId: campaign.id, name: campaign.name });
}

/** The band of key figures, worked out by the API over the campaigns the search and the filter leave. */
function CampaignKpiBand({
  kpis,
  match,
}: {
  readonly kpis: readonly ShowcaseKpi[];
  readonly match: GridMatch;
}): React.JSX.Element {
  const figures = useShowcaseDatasetFigures(AD_CAMPAIGN_DATASET, kpiFigures(kpis), match);
  return <ScenarioKpiBand label="Key figures of the campaigns shown" kpis={kpisFromFigures(kpis, figures)} />;
}

/** The features, built once: the table reads its list on the first render. */
function campaignFeatures(
  port: GridCommandPort<CampaignCommand>,
  onDeleted: (deleted: DeletedCampaign) => void,
  kpis: readonly ShowcaseKpi[],
  exportSink: ExampleExportProps["exportSink"],
): readonly DataTableFeature[] {
  return [
    serverKpiBand((match: GridMatch): React.ReactNode => <CampaignKpiBand kpis={kpis} match={match} />),
    globalSearch(),
    filtering(),
    filterBuilder({ columns: CAMPAIGN_FILTER_COLUMNS }),
    filterChips(),
    sorting(),
    columnVisibility(),
    columnPinning(),
    keyboardNavigation(),
    pagination({ pageSizes: [10, 25, 50] }),
    rowActions({ actions: campaignActions(port, onDeleted), port, rowLabel: (row): string => row.getValue<string>("name") }),
    sideSheet({
      title: (row): string => row.getValue<string>("name"),
      rowLabel: (row): string => row.getValue<string>("name"),
      render: (row): React.ReactNode =>
        withRecord(AdCampaignRowSchema, row, (campaign: AdCampaignRow): React.ReactNode => <CampaignSheet campaign={campaign} />),
    }),
    exportingTo(exportSink, { title: "Ad campaigns", formats: ["csv", "xlsx"] }),
  ];
}

/**
 * Scenario 1. The band of key figures follows the search and the filter. "Filter" builds AND/OR conditions, each then
 * a chip to remove. Sort any chart column by the number behind it. Each row's menu pauses or resumes a campaign,
 * duplicates it as a draft or deletes it, with Undo; the button at the end of a row opens its conversions, spend and
 * audiences in a side sheet. Export writes the page shown as CSV or Excel.
 */
export function DataTableScenario01Example({ exportSink }: ExampleExportProps = {}): React.JSX.Element {
  const source = useShowcaseDatasetSource(AD_CAMPAIGN_DATASET, AdCampaignRowSchema);
  const kpis = showcaseKpisOf(useShowcaseDatasetMeta(AD_CAMPAIGN_DATASET).kpis);
  const port = useShowcaseRowCommands(campaignWrites);
  const [deleted, setDeleted] = React.useState<DeletedCampaign | null>(null);
  const [features] = React.useState((): readonly DataTableFeature[] => campaignFeatures(port, setDeleted, kpis, exportSink));
  /** Puts a deleted campaign back where it stood, and drops the notice. */
  const undo = (campaign: DeletedCampaign): void => {
    setDeleted(null);
    void port.execute({ type: "restore-campaign", commandId: crypto.randomUUID(), rowId: campaign.rowId }, {});
  };

  return (
    <div className="flex w-full flex-col gap-3">
      {deleted === null ? null : (
        <div
          role="status"
          className="flex items-center justify-between gap-2 rounded-md border bg-muted/40 px-3 py-2 text-sm"
          data-slot="scenario-undo"
        >
          <span>{deleted.name} deleted.</span>
          <Button variant="link" size="sm" onClick={(): void => undo(deleted)}>
            Undo
          </Button>
        </div>
      )}
      <DataTable
        source={source}
        columns={COLUMNS}
        getRowId={(campaign: AdCampaignRow): string => campaign.id}
        aria-label="Ad campaigns"
        features={features}
        initialState={INITIAL_STATE}
      />
    </div>
  );
}
