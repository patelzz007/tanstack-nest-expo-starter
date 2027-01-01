// The parts the Advanced scenarios 16 to 30 share (#51, plan 11.3): the band of key figures above a table whose view
// has no key-figure strip of its own. `analytics()` draws that strip only in the DataTable's analytics view, so a
// scenario that needs the plain view's sorting, pinning, windowing or panels draws its tiles here, from the figures
// its dataset works out (`dataset.kpis(rows)`). Every figure arrives as a number and its format; this file only
// writes it, in the showcase's `en-MY`.

import type { DataTableKpi } from "@repo/ui/components/data-table";
import { KpiStatCard, type KpiChange, type KpiChangeDirection, type KpiChangeSentiment } from "@repo/ui/components/kpi-stat-card";
import { formatMinorUnits, formatMinorUnitsCompact } from "@repo/ui/lib/format/money";
import { formatCount, formatPercent, formatPercentChange } from "@repo/ui/lib/format/number";
import type * as React from "react";

import type { SampleKpi } from "@/features/showcase/sample-data/data-grid";
import { SAMPLE_LOCALE } from "@/features/showcase/sample-data/data-grid";

/** A change this small, in percent, reads as no change. */
const FLAT_PERCENT = 0.05;

/** Percent units in a whole. */
const PERCENT = 100;

/** A figure in its format: money in minor units, a percentage in percent units, or a plain number. */
export function kpiValueText(value: number, format: SampleKpi["format"], locale: string = SAMPLE_LOCALE): string {
  switch (format.type) {
    case "currency":
      // The showcase's money is MYR (answer 27); a tile of another currency would need its own minor units.
      return format.notation === "compact"
        ? formatMinorUnitsCompact(value, "MYR", locale)
        : formatMinorUnits(value, "MYR", locale);
    case "percentage":
      return formatPercent(value, locale);
    default:
      return formatCount(Math.round(value * PERCENT) / PERCENT, locale);
  }
}

/** Which way a change went. */
function directionOf(percent: number): KpiChangeDirection {
  if (Math.abs(percent) < FLAT_PERCENT) return "flat";
  return percent > 0 ? "up" : "down";
}

/** Whether a move is good news, by the figure's polarity. */
function sentimentOf(direction: KpiChangeDirection, polarity: SampleKpi["value"]["polarity"]): KpiChangeSentiment {
  if (direction === "flat" || polarity === "neutral") return "neutral";
  const good = polarity === "higher" ? direction === "up" : direction === "down";
  return good ? "positive" : "negative";
}

/** What a tile's change line compares with: the previous period, else the target, else nothing. */
export interface KpiComparison {
  readonly change: KpiChange | undefined;
  readonly comparisonLabel: string | undefined;
}

/**
 * A tile's change: against the previous period when there is one ("+4.2% vs prior period"), else against its target
 * ("−3.1% vs target RM 250,000.00"). A base of zero has no percentage, so it says so instead of dividing by it.
 */
export function kpiComparison(kpi: SampleKpi, previousLabel: string, locale: string = SAMPLE_LOCALE): KpiComparison {
  const { current, previous, target, polarity } = kpi.value;
  const base = previous ?? target;
  if (base === null) return { change: undefined, comparisonLabel: undefined };
  const against = previous === null ? `vs target ${kpiValueText(base, kpi.format, locale)}` : previousLabel;
  if (base === 0) return { change: { status: "noPrevious", label: `Nothing to compare ${against}` }, comparisonLabel: undefined };
  const percent = ((current - base) / Math.abs(base)) * PERCENT;
  const direction = directionOf(percent);
  return {
    change: {
      status: "change",
      direction,
      sentiment: sentimentOf(direction, polarity),
      label: formatPercentChange(Math.round(percent * 10) / 10, locale),
    },
    comparisonLabel: against,
  };
}

/** The props of {@link ScenarioKpiBand}. */
export interface ScenarioKpiBandProps {
  /** The figures, in the order the band shows them. */
  readonly kpis: readonly SampleKpi[];
  /** The band's name, read by screen readers ("Key figures"). */
  readonly label: string;
  /** What a change against the previous period is measured against. */
  readonly previousLabel?: string;
}

/** A row of key-figure tiles: each figure written in its format, with its change and what it is compared with. */
export function ScenarioKpiBand({ kpis, label, previousLabel = "vs prior period" }: ScenarioKpiBandProps): React.JSX.Element {
  return (
    <section aria-label={label}>
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map((kpi: SampleKpi): React.JSX.Element => {
          const comparison = kpiComparison(kpi, previousLabel);
          return (
            <li key={kpi.id}>
              <KpiStatCard
                label={kpi.label}
                value={kpiValueText(kpi.value.current, kpi.format)}
                change={comparison.change}
                comparisonLabel={comparison.comparisonLabel}
                data-kpi-id={kpi.id}
              />
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/**
 * A figure's format as the analytics view's key-figure strip takes it, written. A compiled number or date pattern has
 * no written form left, so a figure in one falls back to the strip's plain number.
 */
function writtenFormat(format: SampleKpi["format"]): DataTableKpi["format"] {
  return format.type === "numberPattern" || format.type === "datePattern" ? undefined : format;
}

/** A dataset's key figures as the DataTable's `kpis` prop takes them, for the scenarios on the analytics view. */
export function dataTableKpis(kpis: readonly SampleKpi[]): DataTableKpi[] {
  return kpis.map((kpi): DataTableKpi => ({
    id: kpi.id,
    label: kpi.label,
    value: kpi.value,
    format: writtenFormat(kpi.format),
  }));
}
