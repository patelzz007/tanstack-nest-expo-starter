import type { GridFacetRequest, GridQuery } from "@repo/contracts";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { sampleCatalog, type SampleRow } from "../../../../test/data-grid/grid-fixtures";
import {
  consoleGridWarnings,
  createArrayGridFacetPort,
  createArrayGridQueryPort,
  createMemoryGridUrlState,
  createFixedGridClock,
  createFixedGridTimeZoneSource,
  createMemoryGridWarnings,
  createRuntimeGridTimeZoneSource,
  emptyGridQuery,
  type GridClock,
  gridWarning,
  type GridWarnings,
  systemGridClock,
} from "../../index";

const rows = ["a", "b", "c", "d", "e"].map((id: string) => ({ id }));

afterEach(() => {
  vi.restoreAllMocks();
});

describe("clocks", () => {
  it("the system clock reads the runtime's time in epoch ms", () => {
    vi.spyOn(Date, "now").mockReturnValue(1_767_225_600_000);
    const clock: GridClock = systemGridClock;
    expect(clock.now()).toBe(1_767_225_600_000);
  });

  it("a fixed clock reads the time it is set to, for tests", () => {
    const clock = createFixedGridClock(10);
    expect(clock.now()).toBe(10);
    clock.set(25);
    expect(clock.now()).toBe(25);
  });
});

describe("time-zone sources", () => {
  it("the runtime source reads the runtime's own zone, and falls back when it names none", () => {
    const runtime = createRuntimeGridTimeZoneSource("UTC");
    expect(runtime.current()).toBe(new Intl.DateTimeFormat().resolvedOptions().timeZone);
    const real = new Intl.DateTimeFormat().resolvedOptions();
    vi.spyOn(Intl.DateTimeFormat.prototype, "resolvedOptions").mockReturnValue({ ...real, timeZone: "" });
    expect(runtime.current()).toBe("UTC");
    expect(createRuntimeGridTimeZoneSource().current()).toBe("Asia/Kuala_Lumpur");
  });

  it("the runtime source keeps one formatter across reads, and builds the next only on refresh", () => {
    const real = new Intl.DateTimeFormat().resolvedOptions();
    const options = vi
      .spyOn(Intl.DateTimeFormat.prototype, "resolvedOptions")
      .mockReturnValue({ ...real, timeZone: "Asia/Tokyo" });
    const runtime = createRuntimeGridTimeZoneSource();
    runtime.current();
    runtime.current();
    runtime.current();
    expect(new Set(options.mock.contexts).size).toBe(1);
    runtime.refresh();
    runtime.current();
    expect(new Set(options.mock.contexts).size).toBe(2);
  });

  it("the runtime source tells its listeners when a refresh finds the zone moved, and only then", () => {
    const real = new Intl.DateTimeFormat().resolvedOptions();
    const options = vi.spyOn(Intl.DateTimeFormat.prototype, "resolvedOptions");
    const runtime = createRuntimeGridTimeZoneSource();
    const heard: string[] = [];
    const stop = runtime.subscribe((timeZone: string): void => void heard.push(timeZone));

    options.mockReturnValue({ ...real, timeZone: "Asia/Kuala_Lumpur" });
    expect(runtime.refresh()).toBe("Asia/Kuala_Lumpur");
    expect(runtime.refresh()).toBe("Asia/Kuala_Lumpur");
    options.mockReturnValue({ ...real, timeZone: "America/New_York" });
    expect(runtime.refresh()).toBe("America/New_York");
    stop();
    options.mockReturnValue({ ...real, timeZone: "Europe/London" });
    runtime.refresh();

    expect(heard).toEqual(["America/New_York"]);
  });

  it("a fixed source answers its zone and never calls a listener back", () => {
    const listener = vi.fn();
    const fixed = createFixedGridTimeZoneSource("America/New_York");
    expect(fixed.current()).toBe("America/New_York");
    fixed.subscribe(listener)();
    expect(listener).not.toHaveBeenCalled();
  });
});

describe("warnings", () => {
  it("the console adapter writes one line with the code", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation((): void => undefined);
    const warnings: GridWarnings = consoleGridWarnings;
    warnings.warn(gridWarning("feature-repeated", "sorting", "sorting is listed twice"));
    expect(warn).toHaveBeenCalledWith("[data-grid] feature-repeated: sorting is listed twice");
  });

  it("the memory adapter keeps every warning in order, and can be cleared", () => {
    const warnings = createMemoryGridWarnings();
    warnings.warn(gridWarning("feature-repeated", "a", "first"));
    warnings.warn(gridWarning("invalid-option", "b", "second"));
    expect(warnings.list().map((warning) => warning.message)).toEqual(["first", "second"]);
    warnings.clear();
    expect(warnings.list()).toEqual([]);
  });
});

describe("createArrayGridQueryPort", () => {
  const port = createArrayGridQueryPort(rows);

  it("says it pages and counts, and leaves sorting, filtering, search and grouping to the client", () => {
    expect(port.capabilities).toEqual({ sorting: false, filtering: false, search: false, grouping: false, totals: true });
  });

  it("reads an offset page with the total", async () => {
    const query: GridQuery = { ...emptyGridQuery(2), pagination: { kind: "offset", pageIndex: 1, pageSize: 2 } };
    expect(await port.load(query, {})).toEqual({
      ok: true,
      value: { rows: [{ id: "c" }, { id: "d" }], total: 5, nextCursor: null },
    });
  });

  it("reads cursor pages to the end", async () => {
    const first = await port.load({ ...emptyGridQuery(2), pagination: { kind: "cursor", cursor: null, pageSize: 2 } }, {});
    expect(first).toEqual({ ok: true, value: { rows: [{ id: "a" }, { id: "b" }], total: 5, nextCursor: "2" } });
    const last = await port.load({ ...emptyGridQuery(2), pagination: { kind: "cursor", cursor: "4", pageSize: 2 } }, {});
    expect(last).toEqual({ ok: true, value: { rows: [{ id: "e" }], total: 5, nextCursor: null } });
  });

  it("refuses a cursor it did not give out", async () => {
    const result = await port.load({ ...emptyGridQuery(2), pagination: { kind: "cursor", cursor: "x", pageSize: 2 } }, {});
    expect(result).toEqual({ ok: false, error: { code: "invalid-query", message: "Unknown cursor" } });
  });

  it("answers an aborted load with an error value", async () => {
    const controller = new AbortController();
    controller.abort();
    expect(await port.load(emptyGridQuery(2), { signal: controller.signal })).toEqual({
      ok: false,
      error: { code: "aborted", message: "The load was cancelled" },
    });
  });
});

describe("createArrayGridQueryPort with a catalogue", () => {
  const catalog = sampleCatalog();
  const sample: SampleRow[] = [
    { id: "a", title: "Milk", revenue: 3 },
    { id: "b", title: "Bread", revenue: 1 },
    { id: "c", title: "Milk powder", revenue: 2 },
  ];
  const local = createArrayGridQueryPort(sample, { catalog });

  it("says it filters, searches and sorts itself, and leaves grouping to the engine", () => {
    expect(local.capabilities).toEqual({ sorting: true, filtering: true, search: true, grouping: false, totals: true });
  });

  it("runs the whole query as a server would", async () => {
    const query: GridQuery = {
      ...emptyGridQuery(10),
      search: "milk",
      sorting: [{ field: "revenue", direction: "asc", nulls: "last" }],
    };
    const result = await local.load(query, {});
    expect(result.ok && result.value.rows.map((row: SampleRow): string => row.id)).toEqual(["c", "a"]);
    expect(result.ok && result.value.total).toBe(2);
  });
});

describe("createArrayGridFacetPort", () => {
  const catalog = sampleCatalog();
  const sample: SampleRow[] = [{ id: "a", status: "ACTIVE" }, { id: "b", status: "ACTIVE" }, { id: "c" }];
  const facets = createArrayGridFacetPort(sample, catalog, createMemoryGridWarnings());
  const request: GridFacetRequest = { match: { filter: null, search: "" }, fields: ["status"] };

  it("answers with the facets computed from the rows", async () => {
    expect(await facets.facets(request, {})).toEqual({
      ok: true,
      value: {
        facets: [
          {
            field: "status",
            values: [
              { value: "ACTIVE", count: 2 },
              { value: null, count: 1 },
            ],
            otherCount: 0,
          },
        ],
      },
    });
  });

  it("answers an aborted request with an error value", async () => {
    const controller = new AbortController();
    controller.abort();
    expect(await facets.facets(request, { signal: controller.signal })).toEqual({
      ok: false,
      error: { code: "aborted", message: "The facets were cancelled" },
    });
  });
});

describe("createMemoryGridUrlState", () => {
  it("keeps only the grid's own parameters, and reads the latest write", () => {
    const url = createMemoryGridUrlState(
      ["q", "page"],
      new Map([
        ["q", "milk"],
        ["other", "x"],
      ]),
    );
    expect(url.read()).toEqual(new Map([["q", "milk"]]));
    url.write(
      new Map([
        ["page", "2"],
        ["tab", "y"],
      ]),
      { replace: false },
    );
    expect(url.read()).toEqual(new Map([["page", "2"]]));
  });

  it("adds a history entry for each write unless it replaces, steps back, and tells its listeners", () => {
    const url = createMemoryGridUrlState(["q"]);
    const heard: string[] = [];
    const stop = url.subscribe((params) => heard.push(params.get("q") ?? ""));
    url.write(new Map([["q", "m"]]), { replace: false });
    url.write(new Map([["q", "mi"]]), { replace: true });
    expect(url.history()).toEqual([new Map(), new Map([["q", "mi"]])]);
    url.back();
    expect(url.read()).toEqual(new Map());
    url.back();
    expect(url.history()).toHaveLength(1);
    stop();
    url.write(new Map([["q", "x"]]), { replace: false });
    expect(heard).toEqual(["m", "mi", ""]);
  });
});
