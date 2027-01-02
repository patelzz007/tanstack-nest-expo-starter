// A fake server for the grid's tests (#51, round 2: every sort, filter, search, group, total and pivot is computed on
// the server). Its ports answer over rows the test holds, through the grid engine the API runs (@repo/grid-engine), so
// a test sees what the API would send: the same order, matches, groups, aggregates and pivot. The tests reach the
// engine only here; the package's own code asks its ports.
//
// Each port can `peek`, so the grid draws the answer while it renders, as after a server render: a test reads the rows
// at once, without waiting for a load. `replace` changes the rows the way a write on the server would: a peek then
// answers over the new rows, and the analytics port tells the grid its answer went out of date.

import type {
  GridAnalyticsRequest,
  GridAnalyticsResult,
  GridFacetRequest,
  GridFacets,
  GridPage,
  GridTreeQuery,
} from "@repo/contracts";
import {
  analyseRows,
  defineGridCatalog,
  facetRows,
  type GridCatalog,
  type GridFieldSpec,
  type GridRecord,
  GridRefusal,
  pageRows,
  recordCatalog,
  type RecordField,
} from "@repo/grid-engine";
import type {
  GridAnalyticsPort,
  GridFacetPort,
  GridLoadError,
  GridQueryCapabilities,
  GridQueryPort,
  GridResult,
} from "@repo/ui-kit-logic";
import { z } from "zod";

/** A row as JSON, which is how the engine reads it. */
const RecordSchema = z.record(z.string(), z.json());

/** Any list of JSON values. */
const ListSchema = z.array(z.json());

/** The text of a calendar day. */
const CALENDAR_DAY = /^\d{4}-\d{2}-\d{2}$/u;

/** What a fake server does itself: everything. */
const CAPABILITIES: GridQueryCapabilities = { sorting: true, filtering: true, search: true, grouping: true, totals: true };

/** How a test describes a field the rows do not make plain: its kind (an instant, say), or money in a currency. */
export type FakeFieldHint = { readonly kind: RecordField["kind"] } | { readonly kind: "money"; readonly currency: string };

/** The options of {@link fakeGrid}. */
export interface FakeGridOptions {
  /** The field that tells the rows apart; `id` unless set. */
  readonly rowId?: string;
  /** The field that holds a row's parent id, for tree rows. */
  readonly parentField?: string;
  /** Fields whose kind the values do not tell. */
  readonly fields?: Readonly<Record<string, FakeFieldHint>>;
  /** Fields the global search looks in; every text field unless set. */
  readonly search?: readonly string[];
  /**
   * Whether a page asked in no order keeps the order the rows are held in, as a dataset with a manual order field
   * reads when the grid sorts by it; unset, it is in id order, as the API's is.
   */
  readonly keepOrder?: boolean;
}

/** The field a fake that keeps its order reads each row's place from. */
const ORDER_FIELD = "__fakeOrder";

/** One thing the grid asked of the fake server. */
export type FakeGridAsk =
  | { readonly kind: "page"; readonly query: GridTreeQuery }
  | { readonly kind: "facets"; readonly request: GridFacetRequest }
  | { readonly kind: "analytics"; readonly request: GridAnalyticsRequest };

/** A fake server over a test's rows, with the grid's read ports. */
export interface FakeGrid<TRow extends object> {
  readonly source: GridQueryPort<TRow>;
  readonly facets: GridFacetPort;
  readonly analytics: GridAnalyticsPort<TRow>;
  /** What the grid asked, oldest first; an answer it asks for again while the rows stay is not listed again. */
  readonly asked: readonly FakeGridAsk[];
  /** The rows now. */
  rows(): readonly TRow[];
  /** Replaces the rows, as a write on the server would. */
  replace(rows: readonly TRow[]): void;
}

/** A row's values as JSON. */
function recordOf(row: object): GridRecord {
  return RecordSchema.parse(JSON.parse(JSON.stringify(row)));
}

/** The kind of a field, read from its first filled value; text when none is. */
function kindOf(values: readonly z.core.util.JSONType[]): RecordField["kind"] {
  const value = values.find((candidate: z.core.util.JSONType): boolean => candidate !== null && candidate !== "");
  if (ListSchema.safeParse(value).success) return "multi";
  if (value === true || value === false) return "boolean";
  if (value === Number(value)) return "number";
  return value === String(value) && CALENDAR_DAY.test(value) ? "date" : "text";
}

/** A field of the rows, as the engine's record catalog reads it. */
function fieldOf(name: string, values: readonly z.core.util.JSONType[], hint: FakeFieldHint | undefined): RecordField {
  const measure: RecordField["measure"] = hint?.kind === "money" ? { kind: "money", currency: hint.currency } : null;
  const hinted = hint === undefined ? kindOf(values) : hint.kind;
  const kind = hinted === "money" ? "number" : hinted;
  return {
    name,
    kind,
    sortable: kind !== "multi",
    searchable: kind === "text" || kind === "multi",
    groupable: kind !== "date" && kind !== "multi",
    measure: measure ?? (kind === "number" ? { kind: "number" } : null),
  };
}

/** The fields of `records`: every name any record has, in the order first seen, then any hinted name none has, and the ones it always has (the id of no rows, the place of rows kept in order). */
function fieldsOf(
  records: readonly GridRecord[],
  hints: Readonly<Record<string, FakeFieldHint>>,
  always: readonly string[],
): RecordField[] {
  const names = [
    ...new Set([...records.flatMap((record: GridRecord): string[] => Object.keys(record)), ...Object.keys(hints), ...always]),
  ];
  return names.map((name: string): RecordField =>
    fieldOf(
      name,
      records.map((record: GridRecord): z.core.util.JSONType => record[name] ?? null),
      hints[name],
    ),
  );
}

/** The catalog of `rows`: each field read from the row's JSON, so the answers hold the test's own row objects. */
function catalogOf<TRow extends object>(rows: readonly TRow[], options: FakeGridOptions): GridCatalog<TRow> {
  // Each row read as JSON once, on its first read; with its place among the rows when the fake keeps their order.
  const places = new Map(rows.map((row: TRow, index: number): readonly [TRow, number] => [row, index]));
  const records = new WeakMap<TRow, GridRecord>();
  const read = (row: TRow): GridRecord => {
    const held = records.get(row);
    if (held !== undefined) return held;
    const record = options.keepOrder === true ? { ...recordOf(row), [ORDER_FIELD]: places.get(row) ?? null } : recordOf(row);
    records.set(row, record);
    return record;
  };
  const stored = recordCatalog(
    fieldsOf(rows.map(read), options.fields ?? {}, [
      ...(rows.length === 0 ? [options.rowId ?? "id"] : []),
      ...(options.keepOrder === true ? [ORDER_FIELD] : []),
    ]),
    options.rowId ?? "id",
    options.parentField,
  );
  const specs = [...stored.fields.values()].map((spec: GridFieldSpec<GridRecord>): GridFieldSpec<TRow> => {
    const { readList, exportText: _exportText, ...rest } = spec;
    return {
      ...rest,
      read: (row: TRow) => spec.read(read(row)),
      ...(readList === undefined ? {} : { readList: (row: TRow): readonly string[] => readList(read(row)) }),
    };
  });
  return defineGridCatalog<TRow>(specs, {
    search: options.search ?? stored.searchFields.map((spec: GridFieldSpec<GridRecord>): string => spec.name),
    id: stored.idField.name,
    parent: stored.parentField?.name ?? null,
  });
}

/** An answer, or the engine's refusal as a load error. */
function answered<TValue>(answer: () => TValue): GridResult<TValue, GridLoadError> {
  try {
    return { ok: true, value: answer() };
  } catch (error) {
    if (!(error instanceof GridRefusal)) throw error;
    return { ok: false, error: { code: "invalid-query", message: error.message } };
  }
}

/** Answers by request, each computed once while the rows stay, so a peek gives the same objects, as the ports require. */
class Answers<TRequest, TValue> {
  private readonly held = new Map<string, GridResult<TValue, GridLoadError>>();

  /** Makes an answer book over `compute`; `ask` hears of each request it computes. */
  public constructor(
    private readonly compute: (request: TRequest) => TValue,
    private readonly ask: (request: TRequest) => void,
  ) {}

  /** The answer to `request`. */
  public of(request: TRequest): GridResult<TValue, GridLoadError> {
    const key = JSON.stringify(request);
    const held = this.held.get(key);
    if (held !== undefined) return held;
    this.ask(request);
    const fresh = answered((): TValue => this.compute(request));
    this.held.set(key, fresh);
    return fresh;
  }

  /** Forgets every answer, after the rows changed. */
  public clear(): void {
    this.held.clear();
  }
}

/** The value of a result, or `null` for a refusal. */
function valueOf<TValue>(result: GridResult<TValue, GridLoadError>): TValue | null {
  return result.ok ? result.value : null;
}

/** `query`, in the rows' own order when it asks for none and the fake keeps that order. */
function orderedQuery(query: GridTreeQuery, options: FakeGridOptions): GridTreeQuery {
  if (options.keepOrder !== true || query.sorting.length > 0) return query;
  return { ...query, sorting: [{ field: ORDER_FIELD, direction: "asc", nulls: "last" }] };
}

/** A fake server holding `initial`, whose ports answer through the grid engine. */
export function fakeGrid<TRow extends object>(initial: readonly TRow[], options: FakeGridOptions = {}): FakeGrid<TRow> {
  let rows = initial;
  let catalog = catalogOf(rows, options);
  const listeners = new Set<() => void>();
  const asked: FakeGridAsk[] = [];
  const pages = new Answers<GridTreeQuery, GridPage<TRow>>(
    (query: GridTreeQuery): GridPage<TRow> => pageRows(rows, catalog, orderedQuery(query, options)),
    (query: GridTreeQuery): void => {
      asked.push({ kind: "page", query });
    },
  );
  const facets = new Answers<GridFacetRequest, GridFacets>(
    (request: GridFacetRequest): GridFacets => facetRows(rows, catalog, request),
    (request: GridFacetRequest): void => {
      asked.push({ kind: "facets", request });
    },
  );
  const analytics = new Answers<GridAnalyticsRequest, GridAnalyticsResult<TRow>>(
    (request: GridAnalyticsRequest): GridAnalyticsResult<TRow> => analyseRows(rows, catalog, request),
    (request: GridAnalyticsRequest): void => {
      asked.push({ kind: "analytics", request });
    },
  );

  return {
    source: {
      capabilities: CAPABILITIES,
      load: (query: GridTreeQuery): Promise<GridResult<GridPage<TRow>, GridLoadError>> => Promise.resolve(pages.of(query)),
      peek: (query: GridTreeQuery): GridPage<TRow> | null => valueOf(pages.of(query)),
    },
    facets: {
      facets: (request: GridFacetRequest): Promise<GridResult<GridFacets, GridLoadError>> => Promise.resolve(facets.of(request)),
    },
    analytics: {
      analyse: (request: GridAnalyticsRequest): Promise<GridResult<GridAnalyticsResult<TRow>, GridLoadError>> =>
        Promise.resolve(analytics.of(request)),
      peek: (request: GridAnalyticsRequest): GridAnalyticsResult<TRow> | null => valueOf(analytics.of(request)),
      subscribe: (notify: () => void): (() => void) => {
        listeners.add(notify);
        return (): void => {
          listeners.delete(notify);
        };
      },
    },
    asked,
    rows: (): readonly TRow[] => rows,
    replace: (next: readonly TRow[]): void => {
      rows = next;
      catalog = catalogOf(rows, options);
      pages.clear();
      facets.clear();
      analytics.clear();
      for (const notify of listeners) notify();
    },
  };
}
