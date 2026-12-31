"use client";

// The strip of key figures above an analytical DataTable. The consumer computes every value; the strip writes each
// one through the formatting domain (in the viewer's locale), works out the change against the previous period with
// the domain's KPI rules (direction, good or bad news by polarity, no change when there is no previous value), and
// draws it with the kit's KPI card, whose direction is words and an icon, never colour alone.

import {
  deriveKpiDisplay,
  formatCellValue,
  formatPercentageValue,
  KpiValueSchema,
  PercentageFormatSpecSchema,
  ColumnFormatSchema,
  type DisplayRegion,
  type FormatResult,
} from "@repo/ui-kit-logic";
import { KpiStatCard, type KpiChange } from "@repo/ui/components/kpi-stat-card";
import type { AnalyticsLabels, DataTableKpi } from "@repo/ui/internal/data-grid/features/analytics-panels/analytics";
import * as React from "react";

/** The props of {@link DataTableKpiStrip}. */
export interface DataTableKpiStripProps {
  readonly kpis: readonly DataTableKpi[];
  readonly labels: AnalyticsLabels;
  readonly region: DisplayRegion;
}

/** A signed change in percent, such as "+12.5%". */
const CHANGE_FORMAT = PercentageFormatSpecSchema.parse({ input: "percent", maximumFractionDigits: 1, signDisplay: "exceptZero" });

/** The text of a format result: what it reads, or the strip's word for a value it cannot write. */
function textOf(result: FormatResult, fallback: string): string {
  return result.kind === "formatted" ? result.text : fallback;
}

/** One key figure's card. */
function KpiCard({
  kpi,
  labels,
  region,
}: {
  readonly kpi: DataTableKpi;
  readonly labels: AnalyticsLabels;
  readonly region: DisplayRegion;
}): React.JSX.Element {
  const parsed = KpiValueSchema.safeParse(kpi.value);
  const format = ColumnFormatSchema.safeParse(kpi.format ?? { type: "number" });
  if (!parsed.success || !format.success) {
    return <KpiStatCard label={kpi.label} value={labels.invalidKpi} icon={kpi.icon} data-kpi-id={kpi.id} data-invalid="" />;
  }
  const display = deriveKpiDisplay(parsed.data);
  const value = textOf(formatCellValue(display.current, format.data, { ...region, nowMs: null }), labels.invalidKpi);
  const change: KpiChange =
    display.percentChange.kind === "value"
      ? {
          status: "change",
          direction: display.direction,
          sentiment: display.sentiment,
          label: textOf(formatPercentageValue(display.percentChange.percent, CHANGE_FORMAT, region.locale), labels.invalidKpi),
        }
      : { status: "noPrevious", label: labels.noPrevious };
  return (
    <KpiStatCard
      label={kpi.label}
      value={value}
      change={change}
      comparisonLabel={change.status === "change" ? labels.comparedWithPrevious : undefined}
      icon={kpi.icon}
      data-kpi-id={kpi.id}
    />
  );
}

/** The key figures, as a labelled list of cards. */
export function DataTableKpiStrip({ kpis, labels, region }: DataTableKpiStripProps): React.JSX.Element {
  return (
    <section aria-label={labels.keyFigures} data-slot="data-table-kpi-strip">
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {kpis.map((kpi) => (
          <li key={kpi.id}>
            <KpiCard kpi={kpi} labels={labels} region={region} />
          </li>
        ))}
      </ul>
    </section>
  );
}
