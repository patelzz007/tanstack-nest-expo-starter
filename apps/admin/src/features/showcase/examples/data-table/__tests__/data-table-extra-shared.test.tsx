// @vitest-environment jsdom
// The business scenarios' shared parts on their own (#51): the key figures' words, the rows a command reaches read
// from a read port (the picked ones, every matching one less the ones left out, refused when there are too many or the
// count changed), one change of every matching row, the bulk and row ports, every matching row read for an export and
// written to a file, the API's counts, and a port whose rows are turned into the table's.
import type { GridFilterGroup, GridPage, GridQuery } from "@repo/contracts";
import type {
  DisplayRegion,
  GridAllMatchingTarget,
  GridBulkActionCommand,
  GridCommandPort,
  GridCommandResult,
  GridFacetPort,
  GridLoadError,
  GridResult,
  GridRowActionCommand,
  ServerExportRequest,
} from "@repo/ui-kit-logic";
import type { GridQueryPort } from "@repo/ui/components/data-table";
import { renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";

import {
  countsOf,
  everyMatchingRow,
  firstGroupOpen,
  kpiChangeOf,
  kpiValueText,
  KPI_NOT_AVAILABLE,
  latestValue,
  mappedSource,
  matchingWrite,
  servedBulkPort,
  servedRowActionPort,
  servedRowsWhere,
  servedTargetRows,
  sourceExport,
  useFacetCounts,
  type PlannedChanges,
  type RowChangesCommand,
} from "@/features/showcase/examples/data-table/data-table-extra-shared";
import { ShowcaseKpiSchema } from "@/features/showcase/utils/showcase-presentation";

/** A row of the small table the ports read. */
interface Fruit {
  readonly id: string;
  readonly name: string;
}

const FRUITS: readonly Fruit[] = ["apple", "banana", "cherry"].map((name, index): Fruit => ({ id: `F${String(index)}`, name }));
const CAPABILITIES = { sorting: true, filtering: true, search: true, grouping: false, totals: true };
const QUERY: GridQuery = {
  sorting: [],
  filter: null,
  search: "",
  pagination: { kind: "offset", pageIndex: 0, pageSize: 10 },
  grouping: [],
};
const REGION: DisplayRegion = { locale: "en-MY", timeZone: "Asia/Kuala_Lumpur" };
const DOWN: GridResult<GridPage<Fruit>, GridLoadError> = { ok: false, error: { code: "unavailable", message: "down" } };

/** A port whose every read answers `pages` in turn (the last one again once they run out). */
function portOf(
  ...pages: readonly GridResult<GridPage<Fruit>, GridLoadError>[]
): GridQueryPort<Fruit> & { readonly asked: GridQuery[] } {
  const asked: GridQuery[] = [];
  return {
    asked,
    capabilities: CAPABILITIES,
    load: (query) => {
      asked.push(query);
      return Promise.resolve(pages.at(Math.min(asked.length - 1, pages.length - 1)) ?? DOWN);
    },
  };
}

/** A read that gives `rows`, counted as `total`. */
function pageOf(rows: readonly Fruit[], total: number | null = rows.length): GridResult<GridPage<Fruit>, GridLoadError> {
  return { ok: true, value: { rows, total, nextCursor: null } };
}

/** A fruit's id. */
function idOf(fruit: Fruit): string {
  return fruit.id;
}

/** An every-matching target. */
function allMatching(fields: Partial<GridAllMatchingTarget> = {}): GridAllMatchingTarget {
  return { kind: "all-matching", queryKey: "q", filter: null, search: "", excludedRowIds: [], count: null, ...fields };
}

/** A change port that answers `result` and keeps what it is sent. */
function changesPort(result: GridCommandResult): GridCommandPort<RowChangesCommand> & { readonly sent: RowChangesCommand[] } {
  const sent: RowChangesCommand[] = [];
  return {
    sent,
    execute: (command) => {
      sent.push(command);
      return Promise.resolve(result);
    },
  };
}

const APPLIED: GridCommandResult = { kind: "applied", commandId: "c" };

describe("the key figures' words", () => {
  /** A figure of `format` with `value`. */
  function kpiOf(format: Record<string, string>, value: Record<string, number | null>) {
    return ShowcaseKpiSchema.parse({
      id: "k",
      label: "K",
      format,
      value: {
        current: 10,
        previous: null,
        target: null,
        forecast: null,
        history: [],
        polarity: "higher",
        flatTolerance: 0,
        ...value,
      },
    });
  }

  it("writes money to the whole sen, and a change on the previous period, the share of a target, or neither", () => {
    expect(kpiValueText(kpiOf({ type: "currency", currency: "MYR" }, { current: 1234.6 }), REGION)).toContain("12.35");
    expect(kpiChangeOf(kpiOf({ type: "number" }, { previous: 8 }), REGION)).toMatchObject({ status: "change", label: "+25%" });
    expect(kpiChangeOf(kpiOf({ type: "number" }, { target: 20 }), REGION)).toEqual({
      status: "noPrevious",
      label: "50% of target",
    });
    expect(kpiChangeOf(kpiOf({ type: "number" }, {}), REGION)).toBeUndefined();
    expect(kpiValueText(kpiOf({ type: "localDate" }, {}), REGION)).toBe(KPI_NOT_AVAILABLE);
  });
});

describe("the small helpers", () => {
  it("keeps the latest value, opens the first group only, and reads counts by value", () => {
    const latest = latestValue(1);
    latest.write(2);
    expect(latest.read()).toBe(2);
    expect(firstGroupOpen([])).toEqual({ default: "collapsed", except: [] });
    expect(firstGroupOpen(["b", "a"]).except).toHaveLength(1);
    expect(countsOf(new Map([["tier", [{ value: true, count: 2 }]]]), "tier").get("true")).toBe(2);
    expect(countsOf(new Map(), "tier").size).toBe(0);
  });
});

describe("the rows a command reaches", () => {
  it("reads every matching row in one read, refusing a read that fails or holds more than one read", async () => {
    expect(await servedRowsWhere(portOf(pageOf(FRUITS)), null, "", {})).toEqual({ ok: true, rows: FRUITS });
    expect(await servedRowsWhere(portOf(pageOf(FRUITS, null)), null, "", {})).toEqual({ ok: true, rows: FRUITS });
    expect(await servedRowsWhere(portOf(DOWN), null, "", {})).toEqual({ ok: false, reason: "down" });
    expect(await servedRowsWhere(portOf(pageOf(FRUITS, 5000)), null, "", {})).toMatchObject({ ok: false });
  });

  it("reads the picked rows by id, or every matching one less those left out, refusing a count that changed", async () => {
    expect(await servedTargetRows(portOf(), { kind: "rows", rowIds: [] }, idOf, {})).toEqual({ ok: true, rows: [] });
    const picked = portOf(pageOf(FRUITS.slice(0, 1)));
    expect(await servedTargetRows(picked, { kind: "rows", rowIds: ["F0"] }, idOf, {})).toEqual({
      ok: true,
      rows: FRUITS.slice(0, 1),
    });
    expect(JSON.stringify(picked.asked.at(0)?.filter)).toContain("F0");
    expect(await servedTargetRows(portOf(DOWN), allMatching(), idOf, {})).toEqual({ ok: false, reason: "down" });
    expect(await servedTargetRows(portOf(pageOf(FRUITS)), allMatching({ excludedRowIds: ["F1"], count: 2 }), idOf, {})).toEqual({
      ok: true,
      rows: [FRUITS.at(0), FRUITS.at(2)],
    });
    expect(await servedTargetRows(portOf(pageOf(FRUITS)), allMatching({ count: 2 }), idOf, {})).toEqual({
      ok: false,
      reason: "The matching rows changed since they were counted. Select them again.",
    });
  });
});

describe("one change of every matching row", () => {
  const change = { where: null, changes: { name: "kiwi" } };
  const filter: GridFilterGroup = {
    kind: "group",
    combinator: "and",
    children: [{ kind: "condition", field: "name", operator: "eq", value: "apple" }],
  };

  it("writes nothing for no picked row, the picked rows by id, and the matching rows less those left out", () => {
    expect(matchingWrite("fruit", { kind: "rows", rowIds: [] }, change)).toEqual([]);
    expect(matchingWrite("fruit", allMatching({ search: "a" }), change)).toEqual([
      { kind: "changeMatching", datasetId: "fruit", match: { filter: null, search: "a" }, changes: { name: "kiwi" } },
    ]);
    const picked = {
      kind: "group",
      combinator: "and",
      children: [{ kind: "condition", field: "id", operator: "in", values: ["F0"] }],
    };
    expect(matchingWrite("fruit", { kind: "rows", rowIds: ["F0"] }, change)).toEqual([
      {
        kind: "changeMatching",
        datasetId: "fruit",
        match: { filter: picked, search: "" },
        changes: { name: "kiwi" },
        confirmed: { match: { filter: picked, search: "" }, count: 1 },
      },
    ]);
    const [counted] = matchingWrite("fruit", allMatching({ search: "a", count: 4 }), { where: filter, changes: {} });
    expect(counted?.kind === "changeMatching" && counted.confirmed).toEqual({ match: { filter: null, search: "a" }, count: 4 });
    const [write] = matchingWrite("fruit", allMatching({ filter, excludedRowIds: ["F1"] }), {
      where: { kind: "group", combinator: "or", children: [] },
      changes: {},
    });
    expect(write?.kind === "changeMatching" && write.match.filter?.children).toEqual([
      filter,
      { kind: "condition", field: "id", operator: "notIn", values: ["F1"] },
      { kind: "group", combinator: "or", children: [] },
    ]);
    const [empty] = matchingWrite("fruit", allMatching({ filter: { kind: "group", combinator: "and", children: [] } }), change);
    expect(empty?.kind === "changeMatching" && empty.match.filter).toBeNull();
  });

  it("sends a uniform change without reading, refusing an empty pick; anything else is read, planned and sent", async () => {
    const changes = changesPort(APPLIED);
    const source = portOf(pageOf(FRUITS));
    const port = servedBulkPort({
      datasetId: "fruit",
      source,
      changes,
      idOf,
      uniform: (command) => (command.actionId === "rename" ? change : null),
      plan: (rows) => (rows.length === 0 ? { ok: false, reason: "none" } : { ok: true, changes: [] }),
    });
    /** The bulk command `actionId` on `target`. */
    const command = (actionId: string, target: GridBulkActionCommand["target"]): GridBulkActionCommand => ({
      type: "row.bulk-action",
      commandId: "c",
      actionId,
      target,
    });
    expect(await port.execute(command("rename", { kind: "rows", rowIds: ["F0"] }), {})).toEqual(APPLIED);
    expect(source.asked).toHaveLength(0);
    expect(await port.execute(command("rename", { kind: "rows", rowIds: [] }), {})).toMatchObject({ kind: "rejected" });
    expect(await port.execute(command("other", allMatching()), {})).toEqual(APPLIED);
    expect(await port.execute(command("other", { kind: "rows", rowIds: [] }), {})).toMatchObject({
      kind: "rejected",
      reason: "none",
    });
    const unread = servedBulkPort({
      datasetId: "fruit",
      source: portOf(DOWN),
      changes,
      idOf,
      plan: () => ({ ok: true, changes: [] }),
    });
    expect(await unread.execute(command("other", allMatching()), {})).toMatchObject({ kind: "rejected", reason: "down" });
    expect(changes.sent).toHaveLength(2);
  });

  it("reads a row action's row again, and refuses when it cannot", async () => {
    const plan = vi.fn((): PlannedChanges => ({ ok: true, changes: [] }));
    const command: GridRowActionCommand = { type: "row.action", commandId: "c", actionId: "go", rowId: "F0" };
    const port = servedRowActionPort({ source: portOf(pageOf(FRUITS.slice(0, 1))), changes: changesPort(APPLIED), idOf, plan });
    expect(await port.execute(command, {})).toEqual(APPLIED);
    expect(plan).toHaveBeenCalledWith(FRUITS.at(0), command);
    const unread = servedRowActionPort({ source: portOf(DOWN), changes: changesPort(APPLIED), idOf, plan });
    expect(await unread.execute(command, {})).toMatchObject({ kind: "rejected", reason: "down" });
  });
});

describe("every matching row, for an export", () => {
  it("reads page after page in the query's order, until the count, an empty page or an uncounted page", async () => {
    const counted = portOf(pageOf(FRUITS.slice(0, 2), 3), pageOf(FRUITS.slice(2), 3));
    const sorting: GridQuery["sorting"] = [{ field: "name", direction: "desc", nulls: "last" }];
    expect(await everyMatchingRow(counted, { ...QUERY, sorting }, {})).toEqual(FRUITS);
    expect(counted.asked.map((query) => [query.sorting, query.pagination])).toEqual([
      [sorting, { kind: "offset", pageIndex: 0, pageSize: 1000 }],
      [sorting, { kind: "offset", pageIndex: 1, pageSize: 1000 }],
    ]);
    expect(await everyMatchingRow(portOf(pageOf(FRUITS, null)), QUERY, {})).toEqual(FRUITS);
    expect(await everyMatchingRow(portOf(pageOf(FRUITS.slice(0, 1), 9), pageOf([], 9)), QUERY, {})).toHaveLength(1);
    await expect(everyMatchingRow(portOf(DOWN), QUERY, {})).rejects.toThrow("down");
  });

  it("writes the rows left in, in the columns asked for that it knows, and fails when the format cannot be written", async () => {
    const write = sourceExport<Fruit>({
      source: portOf(pageOf(FRUITS)),
      columns: [{ id: "name", header: "Name", value: (fruit) => fruit.name }],
      rowId: idOf,
      title: "Fruit",
    });
    const request: ServerExportRequest<GridQuery> = {
      query: QUERY,
      format: "csv",
      columnIds: ["name", "colour"],
      excludedIds: ["F1"],
      values: "formatted",
      formulas: "keep",
      fileName: "Fruit",
      signal: undefined,
    };
    const { file } = await write({ ...request, signal: new AbortController().signal });
    expect(file.name).toBe("Fruit.csv");
    expect(new TextDecoder().decode(file.bytes)).not.toContain("banana");
    await expect(write({ ...request, format: "pdf" })).rejects.toThrow();
  });
});

describe("the API's counts", () => {
  it("starts empty, holds the counts once they come, keeps empty on a refusal, and stops asking when it goes", async () => {
    const answer = vi.fn<GridFacetPort["facets"]>(() =>
      Promise.resolve({
        ok: true,
        value: { facets: [{ field: "name", values: [{ value: "apple", count: 1 }], otherCount: 0 }] },
      }),
    );
    const fields = ["name"];
    const { result, unmount } = renderHook(() => useFacetCounts({ facets: answer }, fields));
    expect(result.current.size).toBe(0);
    await waitFor((): void => {
      expect(result.current.get("name")).toEqual([{ value: "apple", count: 1 }]);
    });
    unmount();
    const refused = renderHook(() =>
      useFacetCounts({ facets: () => Promise.resolve({ ok: false, error: { code: "unavailable", message: "down" } }) }, fields),
    );
    await Promise.resolve();
    expect(refused.result.current.size).toBe(0);
  });
});

describe("a port whose rows are turned", () => {
  it("turns each read, gives the same turned page while the page is the same, and passes a refusal on", async () => {
    const page: GridPage<Fruit> = { rows: FRUITS, total: 3, nextCursor: null };
    const preload = vi.fn(() => null);
    const source: GridQueryPort<Fruit> = {
      capabilities: CAPABILITIES,
      load: () => Promise.resolve({ ok: true, value: page }),
      peek: (query) => (query.search === "" ? page : null),
      preload,
    };
    const names = mappedSource(source, (fruit: Fruit): string => fruit.name);
    expect(await names.load(QUERY, {})).toMatchObject({ ok: true, value: { rows: ["apple", "banana", "cherry"] } });
    expect(names.peek?.(QUERY)).toBe(names.peek?.(QUERY));
    expect(names.peek?.({ ...QUERY, search: "x" })).toBeNull();
    expect(names.preload).toBe(preload);
    const bare = mappedSource(portOf(DOWN), (fruit: Fruit): string => fruit.name);
    expect(await bare.load(QUERY, {})).toEqual(DOWN);
    expect(bare.peek).toBeUndefined();
    expect(bare.preload).toBeUndefined();
  });
});
