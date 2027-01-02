// Advanced scenario 17, Support Scorecard (#51, PRESETS.md): one row per support agent, with the QA score as a ring,
// CSAT as a bar, the reopen rate beside the ticket volume, first reply and resolution times as bars against their
// targets, the SLA as a Met / Breached badge, and a coaching suggestion. A row's detail panel shows the QA score by
// channel. Sorting, the pinned agent, the panel and the key figures are the grid's; the figures come from the dataset.
//
// PRESETS.md lists `conditionalFormatting()` for the SLA flags. It would draw the analytics view, which has no detail
// panel, so the flags are carried by the renderers' own tones and words instead.

import {
  SUPPORT_FIRST_REPLY_TARGET_MINUTES,
  SUPPORT_RESOLUTION_TARGET_HOURS,
  type SupportScorecardRow,
  SupportScorecardRowSchema,
} from "@repo/contracts/showcase";
import type { BadgeVariant } from "@repo/ui/components/badge";
import {
  analyticsCell,
  columnPinning,
  DataTable,
  detailPanel,
  keyboardNavigation,
  sorting,
  type DataTableColumnDef,
  type DataTableFeature,
  type GridState,
} from "@repo/ui/components/data-table";
import { cellRenderer, DataTableCell, type ProgressCellConfig } from "@repo/ui/components/data-table-cells/data-table-cells";
import type * as React from "react";

import { useShowcaseDatasetMeta, useShowcaseDatasetSource } from "@/features/showcase/application/showcase-dataset-source";
import { showcaseKpisOf } from "@/features/showcase/utils/showcase-presentation";

import { EVERY_ROW, ScenarioKpiBand } from "./data-table-scenario-kit-16-30";

/** The dataset the scorecard reads: the 32 agents, on the API. */
export const SUPPORT_DATASET = "support-scorecard";

/** An agent's id. */
function agentId(row: SupportScorecardRow): string {
  return row.id;
}

/** The QA score a team aims for, the same as the key figure's target. */
export const QA_TARGET = 85;

/** A tone a renderer takes. */
type Tone = NonNullable<ProgressCellConfig<SupportScorecardRow>["tone"]>;

/** Each team's badge tone, so a team reads the same on every row. */
const TEAM_TONES: ReadonlyMap<string, BadgeVariant> = new Map<string, BadgeVariant>([
  ["Billing", "blue"],
  ["Orders", "teal"],
  ["Technical", "violet"],
  ["Partners", "orange"],
]);

/** A team's badge tone; an unknown team is plain. */
export function teamTone(team: string): BadgeVariant {
  return TEAM_TONES.get(team) ?? "secondary";
}

/** A time against its target: within it is good, up to half again over is a warning, past that is a miss. */
export function timeTone(value: number, target: number): Tone {
  if (value <= target) return "success";
  return value <= target * 1.5 ? "warning" : "danger";
}

/** A QA score against the target: at or above it is good, within ten points a warning, else a miss. */
export function qaTone(score: number): Tone {
  if (score >= QA_TARGET) return "success";
  return score >= QA_TARGET - 10 ? "warning" : "danger";
}

/** The SLA badge's words and tone: the words carry the state, the colour only repeats it. */
export function slaBadge(sla: SupportScorecardRow["sla"]): { readonly label: string; readonly variant: BadgeVariant } {
  return sla === "met" ? { label: "Met", variant: "success-light" } : { label: "Breached", variant: "destructive-light" };
}

/** The scorecard's columns: the agent pinned, the quality and the times, then the SLA and the coaching. */
export const SUPPORT_COLUMNS: readonly DataTableColumnDef<SupportScorecardRow>[] = [
  {
    accessorKey: "agent",
    header: "Agent",
    size: 220,
    cell: analyticsCell(
      cellRenderer<SupportScorecardRow, "avatar">("avatar", {
        descriptionFor: (row: SupportScorecardRow): string => row.id,
      }),
    ),
    meta: { label: "Agent" },
  },
  {
    accessorKey: "team",
    header: "Team",
    cell: analyticsCell(
      cellRenderer<SupportScorecardRow, "badge">("badge", {
        variantFor: (row: SupportScorecardRow): BadgeVariant => teamTone(row.team),
      }),
    ),
    meta: { label: "Team" },
  },
  {
    accessorKey: "qaScore",
    header: "QA",
    cell: analyticsCell(
      cellRenderer<SupportScorecardRow, "progress">("progress", {
        variant: "ring",
        max: 100,
        target: QA_TARGET,
        toneFor: (row: SupportScorecardRow): Tone => qaTone(row.qaScore),
        format: { maximumFractionDigits: 0 },
      }),
    ),
    meta: { label: "QA score", align: "end" },
  },
  {
    accessorKey: "csat",
    header: "CSAT %",
    cell: analyticsCell(
      cellRenderer<SupportScorecardRow, "bar">("bar", {
        max: 100,
        target: 90,
        tone: "info",
        format: { maximumFractionDigits: 1 },
      }),
    ),
    meta: { label: "CSAT", align: "end" },
  },
  {
    accessorKey: "reopenRate",
    header: "Reopened",
    cell: analyticsCell(cellRenderer<SupportScorecardRow, "percentage">("percentage", {})),
    meta: { label: "Reopen rate", align: "end" },
  },
  {
    accessorKey: "tickets",
    header: "Tickets",
    cell: analyticsCell(cellRenderer<SupportScorecardRow, "number">("number", {})),
    meta: { label: "Tickets", align: "end" },
  },
  {
    id: "times",
    header: "Against target",
    columns: [
      {
        accessorKey: "firstReplyMinutes",
        header: `First reply (min, target ${String(SUPPORT_FIRST_REPLY_TARGET_MINUTES)})`,
        cell: analyticsCell(
          cellRenderer<SupportScorecardRow, "bar">("bar", {
            max: 60,
            target: SUPPORT_FIRST_REPLY_TARGET_MINUTES,
            toneFor: (row: SupportScorecardRow): Tone => timeTone(row.firstReplyMinutes, SUPPORT_FIRST_REPLY_TARGET_MINUTES),
            format: { maximumFractionDigits: 1 },
          }),
        ),
        meta: { label: "First reply", align: "end" },
      },
      {
        accessorKey: "resolutionHours",
        header: `Resolution (h, target ${String(SUPPORT_RESOLUTION_TARGET_HOURS)})`,
        cell: analyticsCell(
          cellRenderer<SupportScorecardRow, "bar">("bar", {
            max: 48,
            target: SUPPORT_RESOLUTION_TARGET_HOURS,
            toneFor: (row: SupportScorecardRow): Tone => timeTone(row.resolutionHours, SUPPORT_RESOLUTION_TARGET_HOURS),
            format: { maximumFractionDigits: 1 },
          }),
        ),
        meta: { label: "Resolution", align: "end" },
      },
    ],
  },
  {
    accessorKey: "sla",
    header: "SLA",
    cell: analyticsCell(
      cellRenderer<SupportScorecardRow, "badge">("badge", {
        labelFor: (row: SupportScorecardRow): string => slaBadge(row.sla).label,
        variantFor: (row: SupportScorecardRow): BadgeVariant => slaBadge(row.sla).variant,
      }),
    ),
    meta: { label: "SLA" },
  },
  {
    accessorKey: "slaBreaches",
    header: "Breaches",
    cell: analyticsCell(cellRenderer<SupportScorecardRow, "number">("number", {})),
    meta: { label: "SLA breaches", align: "end" },
  },
  {
    accessorKey: "coaching",
    header: "Coaching",
    enableSorting: false,
    meta: { label: "Coaching" },
  },
];

/** One agent's QA score by channel, each as a bar against the target, with the coaching note under it. */
export function SupportAgentPanel({ agent }: { readonly agent: SupportScorecardRow }): React.JSX.Element {
  return (
    <div className="flex flex-col gap-3 p-4">
      <h3 className="text-sm font-medium">QA score by channel</h3>
      <dl className="grid grid-cols-1 gap-x-6 gap-y-2 sm:grid-cols-2 lg:grid-cols-4">
        {agent.qaByChannel.map((channel): React.JSX.Element => (
          <div key={channel.channel} className="flex flex-col gap-1">
            <dt className="text-xs text-muted-foreground">{channel.channel}</dt>
            <dd>
              <DataTableCell<SupportScorecardRow>
                row={agent}
                value={channel.score}
                spec={cellRenderer<SupportScorecardRow, "bar">("bar", {
                  max: 100,
                  target: QA_TARGET,
                  tone: qaTone(channel.score),
                  format: { maximumFractionDigits: 1 },
                })}
              />
            </dd>
          </div>
        ))}
      </dl>
      <p className="text-sm text-muted-foreground">
        <span className="font-medium text-foreground">Coaching: </span>
        {agent.coaching}
      </p>
    </div>
  );
}

/** The panel of a row's agent; a row that is not an agent opens nothing. */
export function supportPanelOf<TData>(original: TData): React.ReactNode {
  const agent = SupportScorecardRowSchema.safeParse(original);
  return agent.success ? <SupportAgentPanel agent={agent.data} /> : null;
}

/** Sorting, the QA-by-channel panel, the agent pinned while the rest scroll, and the grid's keys. */
const FEATURES: readonly DataTableFeature[] = [
  sorting(),
  detailPanel({ render: (row): React.ReactNode => supportPanelOf(row.original) }),
  columnPinning(),
  keyboardNavigation(),
];

/** Opens with the lowest QA first, so who needs coaching is on top, and the agent frozen at the start. */
const INITIAL_STATE: Partial<GridState> = {
  pagination: EVERY_ROW,
  sorting: [{ id: "qaScore", desc: false }],
  columnPinning: { start: ["agent"], end: [] },
};

/** The agents under their four key figures: tickets, CSAT, QA score and SLA breaches. */
export function DataTableScenario17Example(): React.JSX.Element {
  const source = useShowcaseDatasetSource(SUPPORT_DATASET, SupportScorecardRowSchema);
  const kpis = showcaseKpisOf(useShowcaseDatasetMeta(SUPPORT_DATASET).kpis);
  return (
    <div className="flex w-full min-w-0 flex-col gap-4">
      <ScenarioKpiBand kpis={kpis} label="Support key figures" />
      <DataTable
        source={source}
        columns={SUPPORT_COLUMNS}
        getRowId={agentId}
        features={FEATURES}
        initialState={INITIAL_STATE}
        maxHeight={560}
        aria-label="Support scorecard"
      />
    </div>
  );
}
