// The million-record scenario of the data grid (#51, spec §5.11 "1,000,000 remote records: cursor-based/server-side
// operation"). It starts the API with GRID_FIXTURES_ENABLED on, pages through the million generated records with
// cursors, sorting, filtering and search through the real HTTP endpoint, times every request, and stops the API by its
// pid. The process, the clock and the HTTP calls are ports, so this module is tested with fakes and
// `grid-million-node.ts` supplies the real ones.

import { z } from "zod";

/** The endpoint of the generated records (`gridContract.generatedRecords.page` in `@repo/contracts`). */
export const GRID_MILLION_PATH = "/grid-fixtures/records";

/** How many generated records the API serves (`GENERATED_RECORD_COUNT`). */
export const GRID_MILLION_RECORDS = 1_000_000;

/** One condition of a wire filter, as `GridFilterConditionSchema` takes it. */
export interface WireCondition {
  readonly kind: "condition";
  readonly field: string;
  readonly operator: "eq" | "gt" | "in";
  readonly value?: string | number;
  readonly values?: readonly string[];
}

/** A grid query as the endpoint's body (`GridQuerySchema`), with what the scenarios use. */
export interface WireQuery {
  readonly sorting: readonly { readonly field: string; readonly direction: "asc" | "desc"; readonly nulls: "last" }[];
  readonly filter: { readonly kind: "group"; readonly combinator: "and"; readonly children: readonly WireCondition[] } | null;
  readonly search: string;
  readonly pagination:
    | { readonly kind: "cursor"; readonly cursor: string | null; readonly pageSize: number }
    | { readonly kind: "offset"; readonly pageIndex: number; readonly pageSize: number };
  readonly grouping: readonly string[];
}

/** One scenario: the first page's query, and how many pages to read at most (`null`: until the last). */
export interface MillionScenario {
  readonly name: string;
  readonly query: WireQuery;
  readonly maxPages: number | null;
}

/** One page as the endpoint answers it, inside the success envelope. */
export const MillionPageSchema = z.object({
  success: z.literal(true),
  data: z.object({
    rows: z.array(z.looseObject({ id: z.string() })),
    total: z.number().int().nonnegative().nullable(),
    nextCursor: z.string().nullable(),
  }),
});

/** What one request gave: its rows and where the next page starts. */
export interface MillionPage {
  readonly rows: number;
  readonly total: number | null;
  readonly nextCursor: string | null;
}

/** A running API: its pid, and how to stop it by that pid. */
export interface RunningApi {
  readonly pid: number;
  stop(): Promise<void>;
}

/** What the scenario needs from the world. */
export interface MillionPorts {
  /** Starts the API on `port` with the generated records on. */
  startApi(port: number): Promise<RunningApi>;
  /** Resolves once the API at `origin` answers its health check; rejects after a timeout. */
  waitUntilReady(origin: string): Promise<void>;
  /** Asks the endpoint at `origin` for one page. */
  queryPage(origin: string, query: WireQuery): Promise<MillionPage>;
  /** Milliseconds, from a monotonic clock. */
  now(): number;
  log(line: string): void;
}

/** The latencies of a scenario, in milliseconds. */
export interface LatencySummary {
  readonly requests: number;
  readonly p50: number;
  readonly p95: number;
  readonly p99: number;
  readonly max: number;
  readonly mean: number;
}

/** What one scenario measured. */
export interface MillionResult {
  readonly name: string;
  readonly rows: number;
  readonly latency: LatencySummary;
  readonly totalMs: number;
  /** Whether the read reached the last page (no next cursor). */
  readonly complete: boolean;
}

/** The port the API is started on unless `--port` says otherwise: inside the range #51's benchmark track was given. */
export const GRID_MILLION_DEFAULT_PORT = 4610;

/** A port the API may be started on: unprivileged, and not a port the dev servers use. */
export const MillionPortSchema = z.coerce
  .number()
  .int()
  .min(3100)
  .max(65_535)
  .refine((port: number): boolean => port !== 4000, { error: "4000 is the dev API's port" });

/** Requests made before the measured ones, so the API's code is warm. */
export const GRID_MILLION_WARMUP_REQUESTS = 5;

const NEWEST_FIRST = [{ field: "createdAt", direction: "desc", nulls: "last" }] satisfies WireQuery["sorting"];

/** A cursor query from the start. */
function fromStart(pageSize: number, parts: Partial<WireQuery> = {}): WireQuery {
  return {
    sorting: NEWEST_FIRST,
    filter: null,
    search: "",
    pagination: { kind: "cursor", cursor: null, pageSize },
    grouping: [],
    ...parts,
  };
}

/** The scenarios, in the order they run. The first reads every one of the million records. */
export const MILLION_SCENARIOS: readonly MillionScenario[] = [
  { name: "every record, newest first, cursor pages of 1,000", query: fromStart(1000), maxPages: null },
  {
    name: "sorted by id, ascending, 200 cursor pages of 100",
    query: fromStart(100, { sorting: [{ field: "id", direction: "asc", nulls: "last" }] }),
    maxPages: 200,
  },
  {
    name: "filtered (ACTIVE in APAC), newest first, 200 cursor pages of 100",
    query: fromStart(100, {
      filter: {
        kind: "group",
        combinator: "and",
        children: [
          { kind: "condition", field: "status", operator: "eq", value: "ACTIVE" },
          { kind: "condition", field: "region", operator: "in", values: ["APAC"] },
        ],
      },
    }),
    maxPages: 200,
  },
  { name: 'search "an" in names, 100 cursor pages of 100', query: fromStart(100, { search: "an" }), maxPages: 100 },
  {
    name: "rare filter (amount > 999,000), 20 scan-limited cursor pages of 100",
    query: fromStart(100, {
      filter: {
        kind: "group",
        combinator: "and",
        children: [{ kind: "condition", field: "amount", operator: "gt", value: 999_000 }],
      },
    }),
    maxPages: 20,
  },
  {
    name: "offset pages 9,900 to 9,999 of 100 (the last 10,000 records)",
    query: fromStart(100, { pagination: { kind: "offset", pageIndex: 9900, pageSize: 100 } }),
    maxPages: 100,
  },
];

/** The value at percentile `p` (0–100) of sorted samples, by the nearest-rank method; 0 for none. */
export function percentile(sorted: readonly number[], p: number): number {
  const index = Math.min(sorted.length, Math.max(1, Math.ceil((p / 100) * sorted.length))) - 1;
  // The one sample at the rank; with no samples the slice is empty and the result 0.
  return sorted.slice(index, index + 1).reduce((_none: number, sample: number): number => sample, 0);
}

/** The latency summary of some samples. */
export function summarise(samples: readonly number[]): LatencySummary {
  const sorted = samples.toSorted((left: number, right: number): number => left - right);
  const total = sorted.reduce((sum: number, sample: number): number => sum + sample, 0);
  return {
    requests: sorted.length,
    p50: percentile(sorted, 50),
    p95: percentile(sorted, 95),
    p99: percentile(sorted, 99),
    max: sorted.at(-1) ?? 0,
    mean: sorted.length === 0 ? 0 : total / sorted.length,
  };
}

/** The query of the page after `page`: the next cursor, or the next offset page. `null` when there is none. */
export function nextQuery(query: WireQuery, page: MillionPage): WireQuery | null {
  const { pagination } = query;
  if (pagination.kind === "offset") {
    return page.rows < pagination.pageSize
      ? null
      : { ...query, pagination: { ...pagination, pageIndex: pagination.pageIndex + 1 } };
  }
  return page.nextCursor === null ? null : { ...query, pagination: { ...pagination, cursor: page.nextCursor } };
}

/** Reads one scenario's pages in order, timing each request. */
export async function runScenario(scenario: MillionScenario, origin: string, ports: MillionPorts): Promise<MillionResult> {
  const samples: number[] = [];
  let rows = 0;
  let query: WireQuery | null = scenario.query;
  const started = ports.now();
  while (query !== null && (scenario.maxPages === null || samples.length < scenario.maxPages)) {
    const before = ports.now();
    const page = await ports.queryPage(origin, query);
    samples.push(ports.now() - before);
    rows += page.rows;
    query = nextQuery(query, page);
  }
  return { name: scenario.name, rows, latency: summarise(samples), totalMs: ports.now() - started, complete: query === null };
}

/** A number of milliseconds as the report prints it. */
function ms(value: number): string {
  return value.toFixed(1);
}

/** The results as a Markdown table, for PERFORMANCE.md. */
export function formatMillionReport(results: readonly MillionResult[]): string[] {
  return [
    "| Scenario | Requests | Rows | p50 ms | p95 ms | p99 ms | Max ms | Mean ms | Total s | Reached the end |",
    "| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |",
    ...results.map(
      ({ name, rows, latency, totalMs, complete }: MillionResult): string =>
        `| ${name} | ${latency.requests.toLocaleString("en")} | ${rows.toLocaleString("en")} | ${ms(latency.p50)} | ${ms(latency.p95)} | ${ms(latency.p99)} | ${ms(latency.max)} | ${ms(latency.mean)} | ${(totalMs / 1000).toFixed(2)} | ${complete ? "yes" : "no"} |`,
    ),
  ];
}

/**
 * Starts the API on `port`, warms it up, runs every scenario, and stops the API by its pid, also when a scenario
 * fails. Returns the results; the full read of the first scenario must count every one of the million records.
 */
export async function runGridMillion(
  port: number,
  ports: MillionPorts,
  scenarios: readonly MillionScenario[] = MILLION_SCENARIOS,
): Promise<MillionResult[]> {
  const origin = `http://127.0.0.1:${String(port)}`;
  const api = await ports.startApi(port);
  ports.log(`grid-million: the API is starting on ${origin} (pid ${String(api.pid)}).`);
  try {
    await ports.waitUntilReady(origin);
    // The first scenario's first page, a few times, so the measured requests do not pay for the API's cold start.
    const warmUp = scenarios
      .slice(0, 1)
      .flatMap((scenario: MillionScenario): WireQuery[] =>
        Array.from({ length: GRID_MILLION_WARMUP_REQUESTS }, (): WireQuery => scenario.query),
      );
    for (const query of warmUp) await ports.queryPage(origin, query);
    const results: MillionResult[] = [];
    for (const scenario of scenarios) {
      const result = await runScenario(scenario, origin, ports);
      ports.log(`grid-million: ${scenario.name}: ${String(result.latency.requests)} requests, p95 ${ms(result.latency.p95)} ms.`);
      results.push(result);
    }
    return results;
  } finally {
    await api.stop();
    ports.log(`grid-million: the API (pid ${String(api.pid)}) is stopped.`);
  }
}
