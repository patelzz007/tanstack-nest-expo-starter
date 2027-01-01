// The parts the 12 business scenarios (PRESETS.md E1 to E12, spec §8.2) share: the strip of key figures above a table,
// the frame a scenario sits in, and an index of rows by id. Each scenario computes its own figures (the dataset's
// `kpis`); the strip only writes them, through the formatting domain in the viewer's locale, with the kit's KPI card.

import {
  deriveKpiDisplay,
  formatCellValue,
  formatPercentageValue,
  PercentageFormatSpecSchema,
  type DisplayRegion,
  type FormatResult,
} from "@repo/ui-kit-logic";
import { useViewerDisplayRegion } from "@repo/ui/components/data-table-cells/data-table-cells";
import { KpiStatCard, type KpiChange } from "@repo/ui/components/kpi-stat-card";
import * as React from "react";

import { SAMPLE_LOCALE, type SampleKpi } from "@/features/showcase/sample-data/data-grid";

/** What a figure reads when its value or format cannot be written. */
export const KPI_NOT_AVAILABLE = "Not available";

/** A signed change in percent, such as "+12.5%". */
const CHANGE_FORMAT = PercentageFormatSpecSchema.parse({ input: "percent", maximumFractionDigits: 1, signDisplay: "exceptZero" });

/** A share of a target in percent, such as "82%". */
const SHARE_FORMAT = PercentageFormatSpecSchema.parse({ input: "percent", maximumFractionDigits: 0 });

/** The text of a format result, or the strip's words for a value it cannot write. */
function textOf(result: FormatResult): string {
  return result.kind === "formatted" ? result.text : KPI_NOT_AVAILABLE;
}

/** A figure's value as the card writes it. Money is whole minor units, so an average of money is rounded to one. */
export function kpiValueText(kpi: SampleKpi, region: DisplayRegion): string {
  const display = deriveKpiDisplay(kpi.value);
  const current = kpi.format.type === "currency" ? Math.round(display.current) : display.current;
  return textOf(formatCellValue(current, kpi.format, { ...region, nowMs: null }));
}

/** The line under a figure: its change on the previous period, else how much of its target it reached, else none. */
export function kpiChangeOf(kpi: SampleKpi, region: DisplayRegion): KpiChange | undefined {
  const display = deriveKpiDisplay(kpi.value);
  if (display.percentChange.kind === "value") {
    return {
      status: "change",
      direction: display.direction,
      sentiment: display.sentiment,
      label: textOf(formatPercentageValue(display.percentChange.percent, CHANGE_FORMAT, region.locale)),
    };
  }
  if (display.achievement.kind === "value") {
    return {
      status: "noPrevious",
      label: `${textOf(formatPercentageValue(display.achievement.percent, SHARE_FORMAT, region.locale))} of target`,
    };
  }
  return undefined;
}

/** The props of {@link ExtraKpiStrip}. */
export interface ExtraKpiStripProps {
  /** The strip's name, read by screen readers ("Key figures of the open tasks"). */
  readonly label: string;
  readonly kpis: readonly SampleKpi[];
  /** What a change is measured against, after its percentage ("on last year"). */
  readonly comparisonLabel?: string;
}

/** A scenario's key figures, as a labelled list of the kit's KPI cards. */
export function ExtraKpiStrip({
  label,
  kpis,
  comparisonLabel = "on the previous period",
}: ExtraKpiStripProps): React.JSX.Element {
  const region = useViewerDisplayRegion(SAMPLE_LOCALE);
  return (
    <section aria-label={label} data-slot="extra-kpi-strip">
      <ul className="grid grid-cols-[repeat(auto-fit,minmax(13rem,1fr))] gap-3">
        {kpis.map((kpi): React.JSX.Element => (
          <li key={kpi.id}>
            <KpiStatCard
              label={kpi.label}
              value={kpiValueText(kpi, region)}
              change={kpiChangeOf(kpi, region)}
              comparisonLabel={deriveKpiDisplay(kpi.value).percentChange.kind === "value" ? comparisonLabel : undefined}
              data-kpi-id={kpi.id}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The props of {@link ExtraScenario}. */
export interface ExtraScenarioProps {
  /** The key figures above the table; none for a scenario without any. */
  readonly kpis?: readonly SampleKpi[];
  /** The key figures' name. */
  readonly kpiLabel?: string;
  /** What the figures' changes are measured against. */
  readonly comparisonLabel?: string;
  /** Controls of the scenario's own between the figures and the table, such as Undo. */
  readonly actions?: React.ReactNode;
  readonly children: React.ReactNode;
}

/** The frame of one scenario: its key figures, its own controls, then its table. */
export function ExtraScenario({
  kpis,
  kpiLabel = "Key figures",
  comparisonLabel,
  actions,
  children,
}: ExtraScenarioProps): React.JSX.Element {
  return (
    <div className="flex w-full min-w-0 flex-col gap-4" data-slot="extra-scenario">
      {kpis === undefined || kpis.length === 0 ? null : (
        <ExtraKpiStrip label={kpiLabel} kpis={kpis} comparisonLabel={comparisonLabel} />
      )}
      {actions === undefined ? null : <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      {children}
    </div>
  );
}

/** Rows by id, so a slot or a command that holds only an id reads the typed row. */
export function indexRows<TRow>(rows: readonly TRow[], idOf: (row: TRow) => string): ReadonlyMap<string, TRow> {
  return new Map(rows.map((row): [string, TRow] => [idOf(row), row]));
}
