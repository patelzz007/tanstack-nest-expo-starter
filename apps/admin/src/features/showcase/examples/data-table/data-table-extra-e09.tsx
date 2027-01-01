// Extra scenario E9, Risk register (PRESETS.md): risks grouped by category, each scored likelihood × impact on a heat
// scale, with conditional formatting that marks a score of 15 and above as high and 8 and above as medium. Likelihood,
// impact and status are edited in place; a pure handler recomputes the score and its band, and the key figures follow.

import type { ConditionalRuleInput } from "@repo/ui-kit-logic";
import {
  aggregation,
  analyticsCell,
  conditionalFormatting,
  DataTable,
  grouping,
  totals,
  type DataTableColumnDef,
} from "@repo/ui/components/data-table";
import { cellRenderer, type StatusCellOption } from "@repo/ui/components/data-table-cells/data-table-cells";
import { NativeSelect, NativeSelectOption } from "@repo/ui/components/native-select";
import * as React from "react";

import { riskBandOf, riskRegisterDataset, type RiskRow } from "@/features/showcase/sample-data/data-grid";

import { ExtraScenario, firstGroupOpen } from "./data-table-extra-shared";

/** A risk's status. */
export type RiskStatus = RiskRow["status"];

/** The ratings a likelihood or an impact takes: 1 (rare, minor) to 5 (almost certain, severe). */
export const RISK_RATINGS: readonly number[] = [1, 2, 3, 4, 5];

/** The statuses, with their words and tones. */
export const RISK_STATUSES: readonly (StatusCellOption & { readonly value: RiskStatus })[] = [
  { value: "open", label: "Open", tone: "danger" },
  { value: "mitigating", label: "Mitigating", tone: "warning" },
  { value: "accepted", label: "Accepted", tone: "info" },
  { value: "closed", label: "Closed", tone: "muted" },
];

/** The bands, with their words and tones. */
export const RISK_BANDS: readonly StatusCellOption[] = [
  { value: "high", label: "High", tone: "danger" },
  { value: "medium", label: "Medium", tone: "warning" },
  { value: "low", label: "Low", tone: "success" },
];

/** An edit a person makes to one risk. */
export type RiskEdit =
  | { readonly type: "risk.set-likelihood"; readonly riskId: string; readonly rating: number }
  | { readonly type: "risk.set-impact"; readonly riskId: string; readonly rating: number }
  | { readonly type: "risk.set-status"; readonly riskId: string; readonly status: RiskStatus };

/** A risk rescored from its likelihood and impact: the score, its band, and a residual score no higher than the score. */
export function rescoreRisk(risk: RiskRow, likelihood: number, impact: number): RiskRow {
  const score = likelihood * impact;
  return { ...risk, likelihood, impact, score, band: riskBandOf(score), residualScore: Math.min(risk.residualScore, score) };
}

/** One risk after an edit. */
function editedRisk(risk: RiskRow, edit: RiskEdit): RiskRow {
  switch (edit.type) {
    case "risk.set-likelihood":
      return rescoreRisk(risk, edit.rating, risk.impact);
    case "risk.set-impact":
      return rescoreRisk(risk, risk.likelihood, edit.rating);
    case "risk.set-status":
      return { ...risk, status: edit.status };
  }
}

/** The risks after one edit; only the risk it names changes. */
export function applyRiskEdit(risks: readonly RiskRow[], edit: RiskEdit): readonly RiskRow[] {
  return risks.map((risk): RiskRow => (risk.id === edit.riskId ? editedRisk(risk, edit) : risk));
}

/** A rating from a select's value, or `null` for anything but a whole number from 1 to 5. */
export function riskRatingOf(value: string): number | null {
  return RISK_RATINGS.find((rating): boolean => String(rating) === value) ?? null;
}

/** A status from a select's value, or `null` for a value that is not one. */
export function riskStatusOf(value: string): RiskStatus | null {
  return RISK_STATUSES.find((status): boolean => status.value === value)?.value ?? null;
}

/** The tone of a score's band. */
export function riskToneOf(score: number): "danger" | "warning" | "success" {
  const band = riskBandOf(score);
  if (band === "high") {
    return "danger";
  }
  return band === "medium" ? "warning" : "success";
}

/** The conditional formatting of the two scores: 15 and above is high, 8 and above medium (`riskBandOf`). */
export const RISK_RULES: readonly ConditionalRuleInput[] = ["score", "residualScore"].flatMap(
  (columnId): ConditionalRuleInput[] => [
    {
      id: `${columnId}-high`,
      priority: 0,
      columnId,
      condition: { kind: "threshold", operator: "gte", value: 15 },
      style: { tone: "danger", weight: "strong" },
      stopIfTrue: true,
    },
    {
      id: `${columnId}-medium`,
      priority: 1,
      columnId,
      condition: { kind: "threshold", operator: "gte", value: 8 },
      style: { tone: "warning" },
    },
  ],
);

/** A rating select for one risk. */
function RatingSelect({
  risk,
  label,
  value,
  onRating,
}: {
  readonly risk: RiskRow;
  readonly label: string;
  readonly value: number;
  readonly onRating: (rating: number) => void;
}): React.JSX.Element {
  return (
    <NativeSelect
      size="sm"
      className="w-16"
      aria-label={`${label} of ${risk.id}, ${risk.title}`}
      value={String(value)}
      onChange={(event): void => {
        const rating = riskRatingOf(event.target.value);
        if (rating !== null) {
          onRating(rating);
        }
      }}
    >
      {RISK_RATINGS.map((rating): React.JSX.Element => (
        <NativeSelectOption key={rating} value={String(rating)}>
          {rating}
        </NativeSelectOption>
      ))}
    </NativeSelect>
  );
}

/** A score on the heat scale, tinted by its band. */
const heat = analyticsCell(
  cellRenderer<RiskRow, "heatmap">("heatmap", {
    min: 1,
    max: 25,
    thresholds: [4, 8, 12, 15],
    toneFor: (risk) => riskToneOf(risk.score),
  }),
);
const residualHeat = analyticsCell(
  cellRenderer<RiskRow, "heatmap">("heatmap", {
    min: 1,
    max: 25,
    thresholds: [4, 8, 12, 15],
    toneFor: (risk) => riskToneOf(risk.residualScore),
  }),
);

/** The columns; `edit` applies a person's change. */
function columnsFor(edit: (change: RiskEdit) => void): readonly DataTableColumnDef<RiskRow>[] {
  return [
    { accessorKey: "id", header: "Risk" },
    { accessorKey: "title", header: "Title" },
    {
      accessorKey: "category",
      header: "Category",
      cell: analyticsCell(cellRenderer<RiskRow, "badge">("badge", { variant: "outline" })),
    },
    { accessorKey: "owner", header: "Owner", cell: analyticsCell(cellRenderer<RiskRow, "avatar">("avatar", {})) },
    {
      accessorKey: "likelihood",
      header: "Likelihood",
      cell: ({ row }): React.JSX.Element => (
        <RatingSelect
          risk={row.original}
          label="Likelihood"
          value={row.original.likelihood}
          onRating={(rating): void => {
            edit({ type: "risk.set-likelihood", riskId: row.original.id, rating });
          }}
        />
      ),
    },
    {
      accessorKey: "impact",
      header: "Impact",
      cell: ({ row }): React.JSX.Element => (
        <RatingSelect
          risk={row.original}
          label="Impact"
          value={row.original.impact}
          onRating={(rating): void => {
            edit({ type: "risk.set-impact", riskId: row.original.id, rating });
          }}
        />
      ),
    },
    { accessorKey: "score", header: "Score", meta: { align: "end" }, cell: heat },
    {
      accessorKey: "band",
      header: "Band",
      cell: analyticsCell(cellRenderer<RiskRow, "status">("status", { options: RISK_BANDS })),
    },
    { accessorKey: "residualScore", header: "Residual", meta: { align: "end" }, cell: residualHeat },
    {
      accessorKey: "status",
      header: "Status",
      cell: ({ row }): React.JSX.Element => (
        <NativeSelect
          size="sm"
          className="min-w-32"
          aria-label={`Status of ${row.original.id}, ${row.original.title}`}
          value={row.original.status}
          onChange={(event): void => {
            const status = riskStatusOf(event.target.value);
            if (status !== null) {
              edit({ type: "risk.set-status", riskId: row.original.id, status });
            }
          }}
        >
          {RISK_STATUSES.map((status): React.JSX.Element => (
            <NativeSelectOption key={status.value} value={status.value}>
              {status.label}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      ),
    },
    {
      accessorKey: "reviewDue",
      header: "Review due",
      cell: analyticsCell(cellRenderer<RiskRow, "date">("date", { dateOnly: true })),
    },
  ];
}

const FEATURES = [
  grouping({ columns: ["category", "owner", "band", "status"], defaultExpanded: false }),
  aggregation({
    measures: [
      { column: "score", aggregations: [{ aggregator: "average", scale: 1, label: "Average" }] },
      { column: "residualScore", aggregations: [{ aggregator: "average", scale: 1, label: "Average" }] },
    ],
  }),
  totals({ subtotals: "header" }),
  conditionalFormatting({ rules: RISK_RULES }),
];

const RISKS: readonly RiskRow[] = riskRegisterDataset.rows().toArray();
/** The category that sorts first starts open; the others are a click away. */
const FIRST_CATEGORY_OPEN = firstGroupOpen(RISKS.map((risk): string => risk.category));

/** Extra scenario E9: risks by category on a heat scale, rated and closed in place. */
export function DataTableExtraE09Example(): React.JSX.Element {
  const [risks, setRisks] = React.useState<readonly RiskRow[]>(RISKS);
  const edit = React.useCallback((change: RiskEdit): void => {
    setRisks((current): readonly RiskRow[] => applyRiskEdit(current, change));
  }, []);
  const columns = React.useMemo((): readonly DataTableColumnDef<RiskRow>[] => columnsFor(edit), [edit]);
  return (
    <ExtraScenario kpis={riskRegisterDataset.kpis(risks)} kpiLabel="Key figures of the register">
      <DataTable
        data={risks}
        columns={columns}
        getRowId={(risk): string => risk.id}
        aria-label="Risk register"
        features={FEATURES}
        initialAnalyticsState={{ grouping: [{ column: "category" }], groupExpansion: FIRST_CATEGORY_OPEN }}
        maxHeight={560}
      />
    </ExtraScenario>
  );
}
