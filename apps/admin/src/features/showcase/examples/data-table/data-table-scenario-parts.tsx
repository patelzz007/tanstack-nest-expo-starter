// The parts the ReUI Advanced scenario examples share (#51, plan 11.3): the band of key figures above a table, a
// lookup from a grid row back to its record, a command port that applies commands to the example's own state, one
// quick-filter preset per choice of a column, and the Export menu with its files sent where a test asks (the browser's
// downloads otherwise).
// Each scenario computes its figures with its dataset's `kpis(rows)`; the band only writes them, through the
// formatting domain, in the viewer's locale.

import type { GridFilterCondition, GridMatch } from "@repo/contracts";
import {
  deriveKpiDisplay,
  formatCellValue,
  formatPercentageValue,
  PercentageFormatSpecSchema,
  type FileSink,
  type FormatResult,
  type GridCommandBase,
  type GridFieldOption,
  type GridFilterPreset,
  type GridCommandPort,
  type GridCommandResult,
  type KpiDisplay,
} from "@repo/ui-kit-logic";
import { exporting, type DataTableFeature, type DataTableKpi, type ExportingOptions } from "@repo/ui/components/data-table";
import { useDataTableCellFormat } from "@repo/ui/components/data-table-cells/data-table-cells";
import { KpiStatCard, type KpiChange } from "@repo/ui/components/kpi-stat-card";
import type * as React from "react";
import type { z } from "zod";

import type { ShowcaseKpi } from "@/features/showcase/utils/showcase-presentation";

/** What a figure that cannot be written reads. */
const NOT_AVAILABLE = "Not available";

/** A signed change in percent, such as "+12.5%". */
const CHANGE_FORMAT = PercentageFormatSpecSchema.parse({ input: "percent", maximumFractionDigits: 1, signDisplay: "exceptZero" });

/** The text of a format result, or "Not available" for a value it cannot write. */
function textOf(result: FormatResult): string {
  return result.kind === "formatted" ? result.text : NOT_AVAILABLE;
}

/** The props of {@link ScenarioKpiBand}. */
export interface ScenarioKpiBandProps {
  /** The figures, as the scenario's dataset computed them for the rows shown. */
  readonly kpis: readonly ShowcaseKpi[];
  /** The band's accessible name, such as "Key figures of the campaigns shown". */
  readonly label: string;
}

/** The comparison line of one figure: the change on the previous period, else the target, else nothing. */
function changeOf(
  kpi: ShowcaseKpi,
  display: KpiDisplay,
  write: (value: number) => string,
  locale: string,
): KpiChange | undefined {
  if (display.percentChange.kind === "value") {
    return {
      status: "change",
      direction: display.direction,
      sentiment: display.sentiment,
      label: textOf(formatPercentageValue(display.percentChange.percent, CHANGE_FORMAT, locale)),
    };
  }
  if (display.target === null) {
    return undefined;
  }
  const achieved = kpi.value.polarity === "lower" ? display.current <= display.target : display.current >= display.target;
  return {
    status: "change",
    direction: achieved ? "up" : "down",
    sentiment: achieved ? "positive" : "negative",
    label: `Target ${write(display.target)}`,
  };
}

/**
 * The key figures of the rows a scenario shows, as a labelled list of the kit's KPI cards. A figure with a previous
 * value shows its change; one with a target says whether it meets it, in words and an icon, never colour alone.
 */
export function ScenarioKpiBand({ kpis, label }: ScenarioKpiBandProps): React.JSX.Element {
  const { region } = useDataTableCellFormat();
  return (
    <section aria-label={label} data-slot="scenario-kpi-band">
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map((kpi: ShowcaseKpi): React.JSX.Element => {
          const display = deriveKpiDisplay(kpi.value);
          const write = (value: number): string => textOf(formatCellValue(value, kpi.format, { ...region, nowMs: null }));
          const change = changeOf(kpi, display, write, region.locale);
          return (
            <li key={kpi.id}>
              <KpiStatCard
                label={kpi.label}
                value={write(display.current)}
                change={change}
                comparisonLabel={display.percentChange.kind === "value" ? "vs previous period" : undefined}
                data-kpi-id={kpi.id}
              />
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** The options of {@link scenarioKpiBand}. */
export interface ScenarioKpiBandOptions<TRecord> {
  /** The band's accessible name. */
  readonly label: string;
  /** The record's schema: a grid row's record is read back through it, never cast. */
  readonly schema: z.ZodType<TRecord>;
  /** The figures of the records the table shows. */
  readonly kpis: (records: readonly TRecord[]) => readonly ShowcaseKpi[];
}

/**
 * A small feature of the example's own (FEATURE-REGISTRY.md, "Write your own feature"): the key figures of every row
 * that passes the table's search and filters, on every page, above the toolbar. It stands in for the planned
 * `summaryBand()`, which is not built yet. In a tree it sees the rows that are open, as the table's rows before
 * paging are: a tree whose figures must count closed rows too draws `ScenarioKpiBand` over its own records instead.
 */
export function scenarioKpiBand<TRecord>(options: ScenarioKpiBandOptions<TRecord>): DataTableFeature {
  const { label, schema, kpis } = options;
  // The figures of the rows last seen. The table renders on every focus, press and tick, but its rows before paging
  // change only with the data, the filters, the sort or the open rows: parsing every record on each render made a
  // large table slow to use.
  let seen: { readonly rows: readonly object[]; readonly figures: readonly ShowcaseKpi[] } | null = null;
  return {
    id: "scenarioKpiBand",
    requires: [],
    tableFeatures: {},
    slots: {
      wrapRoot: (children, view): React.ReactNode => {
        const { rows } = view.table.getPrePaginatedRowModel();
        if (seen === null || seen.rows !== rows) {
          const records = rows.flatMap((row): TRecord[] => {
            const record = recordOf(schema, row);
            return record === null ? [] : [record];
          });
          seen = { rows, figures: kpis(records) };
        }
        return (
          <>
            <ScenarioKpiBand label={label} kpis={seen.figures} />
            {children}
          </>
        );
      },
    },
  };
}

/**
 * A small feature of the example's own, as {@link scenarioKpiBand}, for a table whose rows the API pages: it draws
 * `band` above the toolbar with the filter and search the table shows, so the band's figures, which the API works out
 * (`useShowcaseDatasetFigures`), are of every matching row, on every page, and follow each change.
 */
export function serverKpiBand(band: (match: GridMatch) => React.ReactNode): DataTableFeature {
  return {
    id: "scenarioKpiBand",
    requires: [],
    tableFeatures: {},
    slots: {
      wrapRoot: (children, view): React.ReactNode => {
        const { filter, search } = view.runtime.query;
        return (
          <>
            {band({ filter, search })}
            {children}
          </>
        );
      },
    },
  };
}

/**
 * The rows of `match` that `condition` also keeps, such as the factories shown that are below the goal: the condition
 * joins the filter's root when that is an "and", and otherwise sits beside it, so the filter nests no deeper than it must.
 */
export function matchWith(match: GridMatch, condition: GridFilterCondition): GridMatch {
  const { filter, search } = match;
  if (filter === null) return { search, filter: { kind: "group", combinator: "and", children: [condition] } };
  if (filter.combinator === "and") return { search, filter: { ...filter, children: [...filter.children, condition] } };
  return { search, filter: { kind: "group", combinator: "and", children: [filter, condition] } };
}

/**
 * A grid row's record, read back through its schema. A feature's callbacks get TanStack's row for any row type, so
 * the record is parsed, never cast; `null` when the row holds something else.
 */
export function recordOf<TRecord, TOriginal>(schema: z.ZodType<TRecord>, row: { readonly original: TOriginal }): TRecord | null {
  const parsed = schema.safeParse(row.original);
  return parsed.success ? parsed.data : null;
}

/**
 * A dataset KPI as the table's strip takes it. The strip writes a number, a currency or a percentage; any other format
 * (a compiled pattern has no written form to pass on) falls back to the strip's plain number.
 */
export function tableKpiOf(kpi: ShowcaseKpi): DataTableKpi {
  const { id, label, value, format } = kpi;
  if (format.type === "number" || format.type === "currency" || format.type === "percentage") {
    return { id, label, value, format };
  }
  return { id, label, value };
}

/** A KPI whose money is written short (RM 52.6M), for a card too narrow for every digit; any other format stays. */
export function compactMoneyKpi(kpi: ShowcaseKpi): ShowcaseKpi {
  return kpi.format.type === "currency" ? { ...kpi, format: { ...kpi.format, notation: "compact" } } : kpi;
}

/** What `render` draws for a grid row's record, or nothing when the row holds something else. */
export function withRecord<TRecord, TOriginal>(
  schema: z.ZodType<TRecord>,
  row: { readonly original: TOriginal },
  render: (record: TRecord) => React.ReactNode,
): React.ReactNode {
  const record = recordOf(schema, row);
  return record === null ? null : render(record);
}

/**
 * A command port that hands each command to `apply` and reports it applied. The showcase has no server: the example
 * keeps its rows in state, and `apply` changes them.
 */
export function localCommandPort<TCommand extends GridCommandBase<string>>(
  apply: (command: TCommand) => void,
): GridCommandPort<TCommand> {
  return {
    execute: (command: TCommand): Promise<GridCommandResult> => {
      apply(command);
      return Promise.resolve({ kind: "applied", commandId: command.commandId });
    },
  };
}

/** What an example that exports takes: where its files go. The showcase gives nothing, so they download. */
export interface ExampleExportProps {
  /** Where the Export menu saves its files in place of the browser's downloads, as a test asks. */
  readonly exportSink?: FileSink;
}

/** `exporting()` with its files saved to `sink` when one is given, else downloaded by the browser. */
export function exportingTo(sink: FileSink | undefined, options: ExportingOptions): DataTableFeature {
  return exporting(sink === undefined ? options : { ...options, sink });
}

/**
 * One quick-filter preset per choice of the column `field`, in the choices' order: pressing one shows only the rows
 * with that choice (and clears the search), pressing it again shows every row. The condition is "is any of" the one
 * choice, as the filter builder writes it, so the builder opens on it.
 */
export function choicePresets(field: string, choices: readonly GridFieldOption[]): GridFilterPreset[] {
  return choices.map((choice: GridFieldOption): GridFilterPreset => ({
    id: `${field}:${String(choice.value)}`,
    label: choice.label,
    filter: {
      kind: "group",
      combinator: "and",
      children: [{ kind: "condition", field, operator: "in", values: [String(choice.value)] }],
    },
    search: "",
  }));
}
