// The parts the 12 business scenarios (PRESETS.md E1 to E12, spec §8.2) share: the strip of key figures above a table,
// the frame a scenario sits in, and the way a scenario acts on rows the API holds (#51). Each scenario reads its rows
// from `/showcase-datasets/:id`, which sorts, filters, searches and pages them; its key figures are the dataset's own,
// from its description. A command finds the rows it reaches through the same read port, so the API matches them with
// the filter and search the grid sends, never the rows on screen; the changes go back as `PATCH` requests. An export of
// every matching row reads them page by page from the API, then writes the file.

import {
  GRID_MAX_PAGE_SIZE,
  type GridFacet,
  type GridFacetValue,
  type GridFilterCondition,
  type GridFilterGroup,
  type GridMatch,
  type GridPage,
  type GridQuery,
  type ShowcaseCellValue,
  type ShowcaseRowsChange,
} from "@repo/contracts";
import {
  csvExportWriter,
  deriveKpiDisplay,
  executeExport,
  formatCellValue,
  formatPercentageValue,
  gridRejected,
  groupPathId,
  jsonExportWriter,
  PercentageFormatSpecSchema,
  type DisplayRegion,
  type ExportColumnDefinition,
  type ExportFile,
  type FileSink,
  type FormatResult,
  type GridBulkActionCommand,
  type GridCallOptions,
  type GridLoadError,
  type GridResult,
  type GridCommandBase,
  type GridCommandPort,
  type GridCommandResult,
  type GridFacetPort,
  type GridRecordTarget,
  type GridRowActionCommand,
  type GroupExpansion,
  type ServerExportRequest,
} from "@repo/ui-kit-logic";
import type { DataTableServerExport, GridQueryPort } from "@repo/ui/components/data-table";
import { useViewerDisplayRegion } from "@repo/ui/components/data-table-cells/data-table-cells";
import { KpiStatCard, type KpiChange } from "@repo/ui/components/kpi-stat-card";
import * as React from "react";

import {
  type ShowcaseRowWrite,
  useShowcaseDatasetMeta,
  useShowcaseRowCommands,
} from "@/features/showcase/application/showcase-dataset-source";
import { type ShowcaseKpi, showcaseKpisOf } from "@/features/showcase/utils/showcase-presentation";

/** The locale the scenarios write their figures in before the viewer's own is known. */
export const EXTRA_LOCALE = "en-MY";

/** The currency of every amount in the scenarios' datasets, in its minor units (sen). */
export const EXTRA_CURRENCY = "MYR";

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
export function kpiValueText(kpi: ShowcaseKpi, region: DisplayRegion): string {
  const display = deriveKpiDisplay(kpi.value);
  const current = kpi.format.type === "currency" ? Math.round(display.current) : display.current;
  return textOf(formatCellValue(current, kpi.format, { ...region, nowMs: null }));
}

/** The line under a figure: its change on the previous period, else how much of its target it reached, else none. */
export function kpiChangeOf(kpi: ShowcaseKpi, region: DisplayRegion): KpiChange | undefined {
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
  readonly kpis: readonly ShowcaseKpi[];
  /** What a change is measured against, after its percentage ("on last year"). */
  readonly comparisonLabel?: string;
}

/** A scenario's key figures, as a labelled list of the kit's KPI cards. */
export function ExtraKpiStrip({
  label,
  kpis,
  comparisonLabel = "on the previous period",
}: ExtraKpiStripProps): React.JSX.Element {
  const region = useViewerDisplayRegion(EXTRA_LOCALE);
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
  readonly kpis?: readonly ShowcaseKpi[];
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

/**
 * The key figures of a dataset, as the API works them out from its rows now (#51): a write refetches them, so they
 * follow every edit. The render waits for them, on the server too, so the first HTML carries them.
 */
export function useExtraKpis(datasetId: string): readonly ShowcaseKpi[] {
  const meta = useShowcaseDatasetMeta(datasetId);
  return React.useMemo((): readonly ShowcaseKpi[] => showcaseKpisOf(meta.kpis), [meta]);
}

/** A value a port reads when it runs, long after the render that last wrote it. */
export interface Latest<TValue> {
  read(): TValue;
  write(value: TValue): void;
}

/** A {@link Latest} that starts at `initial`. */
export function latestValue<TValue>(initial: TValue): Latest<TValue> {
  let current = initial;
  return {
    read: (): TValue => current,
    write: (value: TValue): void => {
      current = value;
    },
  };
}

/**
 * Which groups start open: only the one whose value sorts first (groups are drawn in that order), so a grouped table
 * opens on one group's rows, with the others a click away. No values, no group open.
 */
export function firstGroupOpen(values: readonly string[]): GroupExpansion {
  const first = [...new Set(values)].toSorted((left, right) => left.localeCompare(right)).at(0);
  return { default: "collapsed", except: first === undefined ? [] : [groupPathId([{ kind: "value", value: first }])] };
}

// ---------------------------------------------------------------------------------------------------------------------
// Acting on rows the API holds.
// ---------------------------------------------------------------------------------------------------------------------

/** The rows a command reaches, or why it cannot run. */
export type ServedRows<TRow> =
  | { readonly ok: true; readonly rows: readonly TRow[] }
  | { readonly ok: false; readonly reason: string };

/** A filter that keeps the rows whose `field` is one of `values`. */
export function oneOfFilter(field: string, values: readonly string[]): GridFilterGroup {
  return { kind: "group", combinator: "and", children: [{ kind: "condition", field, operator: "in", values: [...values] }] };
}

/** The first page of at most the protocol's largest size, unsorted, over `filter` and `search`. */
function everyRowQuery(filter: GridFilterGroup | null, search: string, pageIndex: number = 0): GridQuery {
  return {
    sorting: [],
    filter,
    search,
    pagination: { kind: "offset", pageIndex, pageSize: GRID_MAX_PAGE_SIZE },
    grouping: [],
  };
}

/**
 * Every row `filter` and `search` match, read through `source` in one read, so the API finds them. More rows than one
 * read holds are refused, so nothing acts on a part of them.
 */
export async function servedRowsWhere<TRow>(
  source: GridQueryPort<TRow>,
  filter: GridFilterGroup | null,
  search: string,
  call: GridCallOptions,
): Promise<ServedRows<TRow>> {
  const loaded = await source.load(everyRowQuery(filter, search), call);
  if (!loaded.ok) return { ok: false, reason: loaded.error.message };
  const page = loaded.value;
  // A page that does not count its rows is taken as all there is.
  if ((page.total ?? page.rows.length) > page.rows.length) {
    return { ok: false, reason: `Act on at most ${String(GRID_MAX_PAGE_SIZE)} rows at once. Narrow the selection.` };
  }
  return { ok: true, rows: page.rows };
}

/**
 * The rows `target` names, read through `source`, so the API finds them: the picked rows by id, or every row the
 * target's filter and search match, less the ones left out. If that no longer gives the count the person confirmed,
 * nothing runs, so a change never reaches rows nobody counted. A target larger than one read is refused.
 */
export async function servedTargetRows<TRow>(
  source: GridQueryPort<TRow>,
  target: GridRecordTarget,
  idOf: (row: TRow) => string,
  call: GridCallOptions,
): Promise<ServedRows<TRow>> {
  if (target.kind === "rows" && target.rowIds.length === 0) return { ok: true, rows: [] };
  const found =
    target.kind === "rows"
      ? await servedRowsWhere(source, oneOfFilter("id", target.rowIds), "", call)
      : await servedRowsWhere(source, target.filter, target.search, call);
  if (!found.ok) return found;
  const excluded = new Set(target.kind === "rows" ? [] : target.excludedRowIds);
  const rows = found.rows.filter((row): boolean => !excluded.has(idOf(row)));
  if (target.kind === "all-matching" && target.count !== null && rows.length !== target.count) {
    return { ok: false, reason: "The matching rows changed since they were counted. Select them again." };
  }
  return { ok: true, rows };
}

/** A change of some rows, as one command: each write a `PATCH` of one row, or one change of every matching row. */
export interface RowChangesCommand extends GridCommandBase<"showcase.change-rows"> {
  readonly changes: readonly ShowcaseRowWrite[];
}

/** The writes a {@link RowChangesCommand} makes: its own. */
function changesOf(command: RowChangesCommand): readonly ShowcaseRowWrite[] {
  return command.changes;
}

/** The port that sends a scenario's row changes to the API; the table reads the rows again once they are made. */
export function useRowChanges(): GridCommandPort<RowChangesCommand> {
  return useShowcaseRowCommands(changesOf);
}

/** What a scenario makes of the rows a command reaches: the writes to send, or why it will not. */
export type PlannedChanges =
  | { readonly ok: true; readonly changes: readonly ShowcaseRowWrite[] }
  | { readonly ok: false; readonly reason: string };

/**
 * The same change of every row a bulk action reaches that `where` also keeps (`null` keeps them all): one write, so the
 * API finds and changes the rows itself, however many match.
 */
export interface UniformChange {
  readonly where: GridFilterGroup | null;
  readonly changes: Readonly<Record<string, ShowcaseCellValue>>;
}

/** A condition that keeps the rows whose `field` is none of `values`. */
function noneOf(field: string, values: readonly string[]): GridFilterCondition {
  return { kind: "condition", field, operator: "notIn", values: [...values] };
}

/** The groups and conditions that, together, keep the rows of `target` that `where` keeps. */
function targetParts(target: GridRecordTarget, where: GridFilterGroup | null): GridFilterGroup["children"] {
  const picked =
    target.kind === "rows"
      ? oneOfFilter("id", target.rowIds).children
      : [
          ...(target.filter === null || target.filter.children.length === 0 ? [] : [target.filter]),
          ...(target.excludedRowIds.length === 0 ? [] : [noneOf("id", target.excludedRowIds)]),
        ];
  // An "and" group's parts join the others', so the filter stays flat.
  return [...picked, ...(where === null ? [] : where.combinator === "and" ? where.children : [where])];
}

/** The match of the rows `children` keep, with `target`'s search. */
function matchOf(target: GridRecordTarget, children: GridFilterGroup["children"]): GridMatch {
  return {
    filter: children.length === 0 ? null : { kind: "group", combinator: "and", children },
    search: target.kind === "rows" ? "" : target.search,
  };
}

/**
 * The rows the person confirmed: the picked rows and how many, or every row matching and the number they confirmed.
 * A server that does not count gave no number to confirm.
 */
function confirmedOf(target: GridRecordTarget): ShowcaseRowsChange["confirmed"] {
  const count = target.kind === "rows" ? target.rowIds.length : target.count;
  return count === null ? undefined : { match: matchOf(target, targetParts(target, null)), count };
}

/**
 * The one write that makes `change` on every row `target` reaches: the picked rows by id, or every row its filter and
 * search match, less the ones left out. It names the rows the person confirmed, so the API changes nothing, as a
 * conflict, when they are another number now. A pick of no rows writes nothing.
 */
export function matchingWrite(datasetId: string, target: GridRecordTarget, change: UniformChange): readonly ShowcaseRowWrite[] {
  if (target.kind === "rows" && target.rowIds.length === 0) return [];
  const confirmed = confirmedOf(target);
  return [
    {
      kind: "changeMatching",
      datasetId,
      match: matchOf(target, targetParts(target, change.where)),
      changes: change.changes,
      ...(confirmed === undefined ? {} : { confirmed }),
    },
  ];
}

/** What a served bulk port needs: where the rows are, how to send changes, and what a command changes. */
export interface ServedBulkOptions<TRow> {
  readonly datasetId: string;
  readonly source: GridQueryPort<TRow>;
  readonly changes: GridCommandPort<RowChangesCommand>;
  readonly idOf: (row: TRow) => string;
  /** The one change a command makes to every row it reaches, when it makes the same change to each; else `null`. */
  readonly uniform?: (command: GridBulkActionCommand) => UniformChange | null;
  /** The changes `command` makes to `rows`, the rows it reaches as the API holds them now. */
  readonly plan: (rows: readonly TRow[], command: GridBulkActionCommand) => PlannedChanges;
}

/** Sends `planned` as one command, or refuses `commandId` with the reason. No change at all is refused too. */
export function sendPlanned(
  changes: GridCommandPort<RowChangesCommand>,
  commandId: string,
  planned: PlannedChanges,
  call: GridCallOptions,
): Promise<GridCommandResult> {
  if (!planned.ok) return Promise.resolve(gridRejected(commandId, planned.reason));
  return changes.execute({ type: "showcase.change-rows", commandId, changes: planned.changes }, call);
}

/**
 * A bulk action's port over the API. A command that makes the same change to every row it reaches is sent as one
 * change of the matching rows, which the API finds itself. Any other reads the rows the target reaches (the API
 * matches them), plans the changes from them, and sends those. A target it cannot read, or a plan that changes
 * nothing, is refused with the reason.
 */
export function servedBulkPort<TRow>(options: ServedBulkOptions<TRow>): GridCommandPort<GridBulkActionCommand> {
  return {
    execute: async (command: GridBulkActionCommand, call: GridCallOptions): Promise<GridCommandResult> => {
      const uniform = options.uniform?.(command) ?? null;
      if (uniform !== null) {
        const writes = matchingWrite(options.datasetId, command.target, uniform);
        return writes.length === 0
          ? gridRejected(command.commandId, "Pick the rows to change first.")
          : sendPlanned(options.changes, command.commandId, { ok: true, changes: writes }, call);
      }
      const found = await servedTargetRows(options.source, command.target, options.idOf, call);
      if (!found.ok) return gridRejected(command.commandId, found.reason);
      return sendPlanned(options.changes, command.commandId, options.plan(found.rows, command), call);
    },
  };
}

/** Every row `query` matches, read from `source` one largest page at a time, in the query's order. */
export async function everyMatchingRow<TRow>(
  source: GridQueryPort<TRow>,
  query: GridQuery,
  call: GridCallOptions,
): Promise<readonly TRow[]> {
  const rows: TRow[] = [];
  let pageIndex = 0;
  let total = 1;
  while (rows.length < total) {
    const loaded = await source.load({ ...everyRowQuery(query.filter, query.search, pageIndex), sorting: query.sorting }, call);
    if (!loaded.ok) throw new Error(loaded.error.message);
    const page: GridPage<TRow> = loaded.value;
    rows.push(...page.rows);
    // An empty page ends the read, and so does a page that does not count the rows.
    total = page.rows.length === 0 ? rows.length : (page.total ?? rows.length);
    pageIndex += 1;
  }
  return rows;
}

/** What an export of every matching row reads and writes. */
export interface SourceExportOptions<TRow> {
  /** Where the rows are: the API filters, searches and sorts them with the grid's query. */
  readonly source: GridQueryPort<TRow>;
  /** Each column the export can write, by the table's column id. */
  readonly columns: readonly ExportColumnDefinition<TRow>[];
  readonly rowId: (row: TRow) => string;
  /** The title inside the file, where the format has one. */
  readonly title: string;
}

/**
 * The export of every matching row: the rows the grid's query matches, read from the API page by page, less the ones
 * the person left out, in the columns the grid permits and in its order, written as CSV or JSON, with dates in UTC. A
 * failure is thrown, and the dialog says so.
 */
export function sourceExport<TRow>(options: SourceExportOptions<TRow>): DataTableServerExport {
  const byId = new Map(options.columns.map((column): [string, ExportColumnDefinition<TRow>] => [column.id, column]));
  return async (request: ServerExportRequest<GridQuery>): Promise<{ readonly kind: "file"; readonly file: ExportFile }> => {
    const call: GridCallOptions = request.signal === undefined ? {} : { signal: request.signal };
    const matched = await everyMatchingRow(options.source, request.query, call);
    const excluded = new Set(request.excludedIds);
    const rows = matched.filter((row): boolean => !excluded.has(options.rowId(row)));
    const columns = request.columnIds.flatMap((id): ExportColumnDefinition<TRow>[] => {
      const column = byId.get(id);
      return column === undefined ? [] : [column];
    });
    // The handler hands the file to the sink before it answers, so a written file is kept before the outcome comes.
    const written = new Promise<ExportFile>((resolve, reject): void => {
      const sink: FileSink = {
        save: (file: ExportFile): Promise<void> => {
          resolve(file);
          return Promise.resolve();
        },
      };
      void executeExport(
        {
          kind: "export",
          format: request.format,
          rows: { kind: "current-page" },
          values: request.values,
          formulas: request.formulas,
          fileName: request.fileName,
        },
        {
          title: options.title,
          columns,
          rowId: options.rowId,
          currentPage: { kind: "rows", rows },
          loadedRows: rows,
          query: request.query,
          writers: [csvExportWriter(), jsonExportWriter()],
          sink,
          ...call,
        },
      ).then((outcome): void => {
        if (!outcome.ok) reject(new Error(outcome.error.message));
      });
    });
    return { kind: "file", file: await written };
  };
}

/** The values of some fields across every row of a dataset, with how many rows hold each, by field. */
export type FacetCounts = ReadonlyMap<string, readonly GridFacetValue[]>;

/** How many rows hold each value of `facet`, by value as text. */
export function countsOf(counts: FacetCounts, field: string): ReadonlyMap<string, number> {
  return new Map((counts.get(field) ?? []).map((value): [string, number] => [String(value.value), value.count]));
}

/**
 * The values of `fields` across every row, as the API counts them, read once; empty until they come (and on the
 * server, which renders without them). `fields` must be the same array on every render, as a module's constant is.
 */
export function useFacetCounts(facets: GridFacetPort, fields: readonly string[]): FacetCounts {
  const [counts, setCounts] = React.useState<FacetCounts>(new Map());
  React.useEffect((): (() => void) => {
    const controller = new AbortController();
    void facets
      .facets({ match: { filter: null, search: "" }, fields: [...fields] }, { signal: controller.signal })
      .then((answer): void => {
        if (answer.ok)
          setCounts(
            new Map(
              answer.value.facets.map((facet: GridFacet): [string, readonly GridFacetValue[]] => [facet.field, facet.values]),
            ),
          );
      });
    return (): void => {
      controller.abort();
    };
  }, [facets, fields]);
  return counts;
}

/** What a served row action's port needs: where the rows are, how to send changes, and what an action changes. */
export interface ServedRowActionOptions<TRow> {
  readonly source: GridQueryPort<TRow>;
  readonly changes: GridCommandPort<RowChangesCommand>;
  readonly idOf: (row: TRow) => string;
  /** The changes `command` makes to its row as the API holds it now, or `undefined` when the API no longer has it. */
  readonly plan: (row: TRow | undefined, command: GridRowActionCommand) => PlannedChanges;
}

/** A row action's port over the API: it reads the row again (so it acts on what the API holds), plans, and sends. */
export function servedRowActionPort<TRow>(options: ServedRowActionOptions<TRow>): GridCommandPort<GridRowActionCommand> {
  return {
    execute: async (command: GridRowActionCommand, call: GridCallOptions): Promise<GridCommandResult> => {
      const found = await servedTargetRows(options.source, { kind: "rows", rowIds: [command.rowId] }, options.idOf, call);
      if (!found.ok) return gridRejected(command.commandId, found.reason);
      return sendPlanned(options.changes, command.commandId, options.plan(found.rows.at(0), command), call);
    },
  };
}

/**
 * `source` with each page turned into what the table shows (the rows with a draft's edits on them, say). The query
 * goes to the API as it is. A page is turned once, so `peek` gives the same page while the API's page is the same.
 */
export function turnedSource<TFrom, TTo>(
  source: GridQueryPort<TFrom>,
  turnPage: (page: GridPage<TFrom>) => GridPage<TTo>,
): GridQueryPort<TTo> {
  const turned = new WeakMap<GridPage<TFrom>, GridPage<TTo>>();
  /** The page turned, the same object each time for the same page. */
  const turn = (page: GridPage<TFrom>): GridPage<TTo> => {
    const held = turned.get(page);
    if (held !== undefined) return held;
    const next = turnPage(page);
    turned.set(page, next);
    return next;
  };
  const { peek, preload } = source;
  return {
    capabilities: source.capabilities,
    load: async (query: GridQuery, call: GridCallOptions): Promise<GridResult<GridPage<TTo>, GridLoadError>> => {
      const loaded = await source.load(query, call);
      return loaded.ok ? { ok: true, value: turn(loaded.value) } : loaded;
    },
    ...(peek === undefined
      ? {}
      : {
          peek: (query: GridQuery): GridPage<TTo> | null => {
            const page = peek(query);
            return page === null ? null : turn(page);
          },
        }),
    ...(preload === undefined ? {} : { preload }),
  };
}

/**
 * `source` with each row turned into what the table shows (an order with its lines as sub-rows, say). The query goes
 * to the API as it is, so the table's columns must use the dataset's field names. A page is turned once, so `peek`
 * gives the same rows while the page is the same.
 */
export function mappedSource<TFrom, TTo>(source: GridQueryPort<TFrom>, map: (row: TFrom) => TTo): GridQueryPort<TTo> {
  return turnedSource(source, (page: GridPage<TFrom>): GridPage<TTo> => ({ ...page, rows: page.rows.map(map) }));
}
