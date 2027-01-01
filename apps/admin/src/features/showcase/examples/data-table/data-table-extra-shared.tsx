// The parts the 12 business scenarios (PRESETS.md E1 to E12, spec §8.2) share: the strip of key figures above a table,
// the frame a scenario sits in, and an index of rows by id. Each scenario computes its own figures (the dataset's
// `kpis`); the strip only writes them, through the formatting domain in the viewer's locale, with the kit's KPI card.
// The scenarios with commands (E1, E2, E8, E10) also share a store their command ports read the latest rows from, a
// cached row lookup for slot callbacks, and the rows a bulk target names.

import {
  deriveKpiDisplay,
  formatCellValue,
  formatPercentageValue,
  groupPathId,
  matchGridRows,
  PercentageFormatSpecSchema,
  type DisplayRegion,
  type FormatResult,
  type GridFieldCatalog,
  type GroupExpansion,
  type GridRecordTarget,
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

/** A value kept outside React, so a command port reads the latest rows when it runs; the example subscribes to it. */
export interface ScenarioStore<TState> {
  get(): TState;
  set(next: TState): void;
  subscribe(listener: () => void): () => void;
}

/** A store that starts at `initial`. */
export function createScenarioStore<TState>(initial: TState): ScenarioStore<TState> {
  let current = initial;
  const listeners = new Set<() => void>();
  return {
    get: (): TState => current,
    set: (next: TState): void => {
      current = next;
      for (const listener of listeners) {
        listener();
      }
    },
    subscribe: (listener: () => void): (() => void) => {
      listeners.add(listener);
      return (): void => {
        listeners.delete(listener);
      };
    },
  };
}

/** The store's value, rendering again whenever it is set. */
export function useScenarioStore<TState>(store: ScenarioStore<TState>): TState {
  return React.useSyncExternalStore(store.subscribe, store.get, store.get);
}

/** A lookup of rows by id, built again only when it is given a different array. */
export function rowLookup<TRow>(idOf: (row: TRow) => string): (rows: readonly TRow[], id: string) => TRow | undefined {
  let indexed: readonly TRow[] | null = null;
  let index: ReadonlyMap<string, TRow> = new Map<string, TRow>();
  return (rows: readonly TRow[], id: string): TRow | undefined => {
    if (rows !== indexed) {
      indexed = rows;
      index = indexRows(rows, idOf);
    }
    return index.get(id);
  };
}

/** The ids a bulk command reaches, or why it cannot run. */
export type ResolvedTarget =
  | { readonly ok: true; readonly ids: readonly string[] }
  | { readonly ok: false; readonly reason: string };

/**
 * The ids of the rows a bulk target names. Picked rows are the ids still present. Every matching row is found again
 * from the target's own filter and search, through the query domain over the same fields, less the rows unticked; if
 * that no longer gives the count the person confirmed, nothing runs, so a change never reaches rows nobody counted.
 */
export function resolveBulkTarget<TRow>(
  rows: readonly TRow[],
  target: GridRecordTarget,
  catalog: GridFieldCatalog<TRow>,
  idOf: (row: TRow) => string,
): ResolvedTarget {
  if (target.kind === "rows") {
    const present = new Set(rows.map(idOf));
    return { ok: true, ids: target.rowIds.filter((id): boolean => present.has(id)) };
  }
  const matched = matchGridRows(rows, { filter: target.filter, search: target.search, sorting: [] }, catalog);
  if (!matched.ok) {
    return { ok: false, reason: matched.error.message };
  }
  const excluded = new Set(target.excludedRowIds);
  const ids = matched.value.map(idOf).filter((id): boolean => !excluded.has(id));
  if (target.count !== null && ids.length !== target.count) {
    return { ok: false, reason: "The matching rows changed since they were counted. Select them again." };
  }
  return { ok: true, ids };
}

/**
 * Which groups start open: only the one whose value sorts first (groups are drawn in that order), so a grouped table
 * opens on one group's rows, with the others a click away. No values, no group open.
 */
export function firstGroupOpen(values: readonly string[]): GroupExpansion {
  const first = [...new Set(values)].toSorted((left, right) => left.localeCompare(right)).at(0);
  return { default: "collapsed", except: first === undefined ? [] : [groupPathId([{ kind: "value", value: first }])] };
}
