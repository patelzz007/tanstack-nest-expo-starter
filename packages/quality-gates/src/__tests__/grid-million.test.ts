import { describe, expect, it } from "vite-plus/test";

import {
  formatMillionReport,
  GRID_MILLION_WARMUP_REQUESTS,
  MILLION_SCENARIOS,
  MillionPortSchema,
  nextQuery,
  percentile,
  runGridMillion,
  runScenario,
  summarise,
  type MillionPage,
  type MillionPorts,
  type MillionScenario,
  type WireQuery,
} from "../grid-million.ts";

const CURSOR: WireQuery = {
  sorting: [{ field: "createdAt", direction: "desc", nulls: "last" }],
  filter: null,
  search: "",
  pagination: { kind: "cursor", cursor: null, pageSize: 2 },
  grouping: [],
};
const OFFSET: WireQuery = { ...CURSOR, pagination: { kind: "offset", pageIndex: 0, pageSize: 2 } };

/** What a fake run recorded. */
interface Recorded {
  readonly queries: WireQuery[];
  readonly lines: string[];
  readonly events: string[];
}

/**
 * Fake ports over `records` records: cursors are offsets as text, each request takes 10 ms of the fake clock, and the
 * API's start and stop are recorded. `failAt` makes that request (0-based) throw.
 */
function fakePorts(records: number, failAt: number | null = null): { ports: MillionPorts; recorded: Recorded } {
  const recorded: Recorded = { queries: [], lines: [], events: [] };
  let clock = 0;
  const ports: MillionPorts = {
    startApi: (port: number) => {
      recorded.events.push(`start ${String(port)}`);
      return Promise.resolve({
        pid: 42,
        stop: (): Promise<void> => {
          recorded.events.push("stop 42");
          return Promise.resolve();
        },
      });
    },
    waitUntilReady: (origin: string): Promise<void> => {
      recorded.events.push(`ready ${origin}`);
      return Promise.resolve();
    },
    queryPage: (_origin: string, query: WireQuery): Promise<MillionPage> => {
      if (failAt === recorded.queries.length) return Promise.reject(new Error("the API answered 500"));
      recorded.queries.push(query);
      clock += 10;
      const { pagination } = query;
      const start = pagination.kind === "offset" ? pagination.pageIndex * pagination.pageSize : Number(pagination.cursor ?? "0");
      const rows = Math.max(0, Math.min(pagination.pageSize, records - start));
      const end = start + pagination.pageSize;
      return Promise.resolve({ rows, total: records, nextCursor: end < records ? String(end) : null });
    },
    now: (): number => clock,
    log: (line: string): void => void recorded.lines.push(line),
  };
  return { ports, recorded };
}

describe("percentile and summarise", () => {
  it("takes the nearest rank, and 0 for no samples", () => {
    const sorted = Array.from({ length: 100 }, (_, index: number): number => index + 1);
    expect([percentile(sorted, 50), percentile(sorted, 95), percentile(sorted, 99), percentile(sorted, 100)]).toEqual([
      50, 95, 99, 100,
    ]);
    expect(percentile([7], 1)).toBe(7);
    expect(percentile([], 50)).toBe(0);
  });

  it("summarises unsorted samples, and nothing as zeros", () => {
    expect(summarise([30, 10, 20])).toEqual({ requests: 3, p50: 20, p95: 30, p99: 30, max: 30, mean: 20 });
    expect(summarise([])).toEqual({ requests: 0, p50: 0, p95: 0, p99: 0, max: 0, mean: 0 });
  });
});

describe("nextQuery", () => {
  it("follows the next cursor, and stops at the last page", () => {
    expect(nextQuery(CURSOR, { rows: 2, total: null, nextCursor: "abc" })?.pagination).toEqual({
      kind: "cursor",
      cursor: "abc",
      pageSize: 2,
    });
    expect(nextQuery(CURSOR, { rows: 2, total: null, nextCursor: null })).toBeNull();
  });

  it("moves to the next offset page, and stops after a short one", () => {
    expect(nextQuery(OFFSET, { rows: 2, total: 9, nextCursor: null })?.pagination).toEqual({
      kind: "offset",
      pageIndex: 1,
      pageSize: 2,
    });
    expect(nextQuery(OFFSET, { rows: 1, total: 9, nextCursor: null })).toBeNull();
  });
});

describe("runScenario", () => {
  it("reads every page to the end when it has no page limit, timing each request", async () => {
    const { ports, recorded } = fakePorts(5);
    const result = await runScenario({ name: "all", query: CURSOR, maxPages: null }, "http://api", ports);

    expect(recorded.queries.map((query) => (query.pagination.kind === "cursor" ? query.pagination.cursor : null))).toEqual([
      null,
      "2",
      "4",
    ]);
    expect(result).toEqual({
      name: "all",
      rows: 5,
      latency: { requests: 3, p50: 10, p95: 10, p99: 10, max: 10, mean: 10 },
      totalMs: 30,
      complete: true,
    });
  });

  it("stops at its page limit, short of the end", async () => {
    const { ports } = fakePorts(100);
    const result = await runScenario({ name: "some", query: OFFSET, maxPages: 3 }, "http://api", ports);
    expect([result.rows, result.latency.requests, result.complete]).toEqual([6, 3, false]);
  });
});

describe("runGridMillion", () => {
  const scenarios: readonly MillionScenario[] = [
    { name: "cursor", query: CURSOR, maxPages: null },
    { name: "offset", query: OFFSET, maxPages: 2 },
  ];

  it("starts the API, waits for it, warms it up, runs every scenario, and stops it by its pid", async () => {
    const { ports, recorded } = fakePorts(4);
    const results = await runGridMillion(4610, ports, scenarios);

    expect(recorded.events).toEqual(["start 4610", "ready http://127.0.0.1:4610", "stop 42"]);
    expect(recorded.queries).toHaveLength(GRID_MILLION_WARMUP_REQUESTS + 2 + 2);
    expect(results.map((result) => [result.name, result.rows])).toEqual([
      ["cursor", 4],
      ["offset", 4],
    ]);
    expect(recorded.lines.at(0)).toBe("grid-million: the API is starting on http://127.0.0.1:4610 (pid 42).");
    expect(recorded.lines.at(-1)).toBe("grid-million: the API (pid 42) is stopped.");
  });

  it("stops the API by its pid when a request fails", async () => {
    const { ports, recorded } = fakePorts(4, 6);
    await expect(runGridMillion(4610, ports, scenarios)).rejects.toThrow("the API answered 500");
    expect(recorded.events.at(-1)).toBe("stop 42");
  });

  it("runs with no scenarios and no warm-up", async () => {
    const { ports, recorded } = fakePorts(4);
    expect(await runGridMillion(4610, ports, [])).toEqual([]);
    expect(recorded.queries).toEqual([]);
  });
});

describe("the scenarios", () => {
  it("read every record first, then sort, filter, search and page by offset, each within the wire's bounds", () => {
    expect(MILLION_SCENARIOS.at(0)?.maxPages).toBeNull();
    expect(MILLION_SCENARIOS.map((scenario) => scenario.query.pagination.pageSize).every((size) => size <= 1000)).toBe(true);
    expect(MILLION_SCENARIOS.some((scenario) => scenario.query.filter !== null)).toBe(true);
    expect(MILLION_SCENARIOS.some((scenario) => scenario.query.search !== "")).toBe(true);
    expect(MILLION_SCENARIOS.some((scenario) => scenario.query.pagination.kind === "offset")).toBe(true);
  });
});

describe("MillionPortSchema", () => {
  it("takes an unprivileged port from 3100, and never the dev API's 4000", () => {
    expect(MillionPortSchema.parse("4610")).toBe(4610);
    expect(MillionPortSchema.safeParse(3000).success).toBe(false);
    expect(MillionPortSchema.safeParse(4000).success).toBe(false);
    expect(MillionPortSchema.safeParse(70_000).success).toBe(false);
  });
});

describe("formatMillionReport", () => {
  it("prints a Markdown table row per scenario", () => {
    const lines = formatMillionReport([
      {
        name: "all",
        rows: 1_000_000,
        latency: { requests: 1000, p50: 1.25, p95: 2.5, p99: 3, max: 9.99, mean: 1.5 },
        totalMs: 1500,
        complete: true,
      },
      { name: "some", rows: 6, latency: { requests: 3, p50: 1, p95: 1, p99: 1, max: 1, mean: 1 }, totalMs: 3, complete: false },
    ]);
    expect(lines).toEqual([
      "| Scenario | Requests | Rows | p50 ms | p95 ms | p99 ms | Max ms | Mean ms | Total s | Reached the end |",
      "| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |",
      "| all | 1,000 | 1,000,000 | 1.3 | 2.5 | 3.0 | 10.0 | 1.5 | 1.50 | yes |",
      "| some | 3 | 6 | 1.0 | 1.0 | 1.0 | 1.0 | 1.0 | 0.00 | no |",
    ]);
  });
});
