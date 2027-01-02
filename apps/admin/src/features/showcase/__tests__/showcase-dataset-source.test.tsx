// @vitest-environment jsdom
import type {
  GridAnalyticsGroupRow,
  GridAnalyticsRequest,
  GridAnalyticsResult,
  GridFileExportRequest,
  GridGroupKey,
  GridMatch,
  ShowcaseDatasetMeta,
  ShowcaseRow,
} from "@repo/contracts";
import { TeamMemberRowSchema } from "@repo/contracts/showcase";
import { render, renderHook, screen, waitFor } from "@testing-library/react";
import * as React from "react";
import { describe, expect, it } from "vite-plus/test";

import { fakeShowcaseApi, NO_ROWS } from "../../../../test/showcase/fake-showcase-api";
import type { AskedAdd, AskedChangeMatching, AskedMove, AskedRemove } from "../../../../test/showcase/fake-showcase-api";
import { storedDataset } from "../../../../test/showcase/stored-showcase-data";
import {
  figureKey,
  type ShowcaseDatasetExport,
  type ShowcaseDatasetFigure,
  useShowcaseDatasetFigures,
  useShowcaseDatasetValues,
  useShowcaseDatasetAnalytics,
  useShowcaseDatasetExport,
  useShowcaseDatasetFacets,
  useShowcaseDatasetMeta,
  useShowcaseDatasetSource,
  useShowcaseRowCommands,
  type ShowcaseRowChangeInput,
  type ShowcaseRowWrite,
} from "../application/showcase-dataset-source";

const META: ShowcaseDatasetMeta = {
  id: "risk-register",
  rowId: "id",
  total: 12,
  fields: [],
  scenario: {
    id: "risk-register",
    number: "22",
    title: "Risk Register",
    catalogue: "advanced",
    entry: "DataTable",
    preset: "records",
  },
  columns: [],
  kpis: [{ id: "open", value: 7 }],
  workbook: null,
};

interface TidyRisks {
  readonly type: "tidy";
  readonly commandId: string;
  readonly version: number | null;
}

/** A tidy adds a risk, removes RSK-2 at the version seen, accepts every open risk and reassigns RSK-1. */
const TIDY_ROUTE = (command: TidyRisks): readonly ShowcaseRowWrite[] => [
  { kind: "add", datasetId: "risk-register", values: { title: "New risk", tags: [] }, draftId: "draft" },
  { kind: "remove", datasetId: "risk-register", rowId: "RSK-2", version: command.version },
  {
    kind: "changeMatching",
    datasetId: "risk-register",
    match: { filter: null, search: "open" },
    changes: { status: "accepted" },
  },
  { kind: "change", datasetId: "risk-register", rowId: "RSK-1", changes: { owner: "Aina" }, version: null },
];

/** A move of one step, at the version seen. */
interface MoveStep {
  readonly type: "move";
  readonly commandId: string;
  readonly version: number;
}

interface CloseRisk {
  readonly type: "close";
  readonly commandId: string;
  readonly rowId: string;
}

/** The change a close makes; a row named "none" makes none. */
const closeRoute = (command: CloseRisk): readonly ShowcaseRowChangeInput[] | null =>
  command.rowId === "none"
    ? null
    : [{ datasetId: "risk-register", rowId: command.rowId, changes: { status: "closed" }, version: 1 }];

/** A grouped request of the team members, by status, with the groups open. */
const GROUPS_REQUEST: GridAnalyticsRequest = {
  kind: "groups",
  match: { filter: null, search: "" },
  levels: [{ field: "status", sort: [] }],
  measures: [],
  rowSorting: [],
  grandTotal: false,
  expansion: { default: "expanded", except: [] },
  pageSizes: [50, 50],
  groupPageSizes: [],
  cursors: [],
};

/** The first stored team member, as the API sends it. */
const MEMBER: ShowcaseRow = storedDataset("team-members").rows.at(0) ?? {};

/** A grouped answer: one open group holding the member, and one closed group. */
const GROUPED: GridAnalyticsResult<ShowcaseRow> = {
  kind: "groups",
  rowCount: 1,
  childCount: 2,
  total: null,
  idField: "id",
  children: {
    kind: "groups",
    nextCursor: null,
    groups: [
      {
        key: { kind: "value", value: "active" },
        path: [{ kind: "value", value: "active" }],
        conditions: [],
        rowCount: 1,
        childCount: 1,
        aggregates: [],
        children: { kind: "rows", rows: [MEMBER], nextCursor: null },
      },
      {
        key: { kind: "null" },
        path: [{ kind: "null" }],
        conditions: [],
        rowCount: 0,
        childCount: 0,
        aggregates: [],
        children: null,
      },
    ],
  },
};

const PIVOT: GridAnalyticsResult<ShowcaseRow> = { kind: "pivot", groups: [], total: null, truncated: null };

describe("the showcase's datasets over the API", () => {
  it("analyse a dataset on the server, reading the open groups' records once per answer", async () => {
    const answers = [GROUPED, PIVOT];
    const fake = fakeShowcaseApi(NO_ROWS, { analytics: () => answers.shift() ?? PIVOT });
    const { result } = renderHook(() => useShowcaseDatasetAnalytics("team-members", TeamMemberRowSchema), {
      wrapper: fake.Providers,
    });

    expect(result.current.peek?.(GROUPS_REQUEST)).toBeNull();
    const grouped = await result.current.analyse(GROUPS_REQUEST, {});
    expect(grouped).toMatchObject({ ok: true, value: { kind: "groups" } });
    const peeked = result.current.peek?.(GROUPS_REQUEST);
    expect(peeked).toBe(grouped.ok ? grouped.value : undefined);
    // A write outdates the answers it gave: the table is told, through the adapter.
    const stop = result.current.subscribe?.((): void => undefined);
    expect(stop).toBeTypeOf("function");
    stop?.();
    const pivot = await result.current.analyse({ ...GROUPS_REQUEST, grandTotal: true }, {});
    expect(pivot).toEqual({ ok: true, value: PIVOT });
  });

  it("answer an analytics failure as the port's error", async () => {
    const fake = fakeShowcaseApi(NO_ROWS);
    const { result } = renderHook(() => useShowcaseDatasetAnalytics("team-members", TeamMemberRowSchema), {
      wrapper: fake.Providers,
    });

    expect(await result.current.analyse(GROUPS_REQUEST, {})).toMatchObject({ ok: false });
  });

  it("read a dataset's pages and counts its values", async () => {
    const fake = fakeShowcaseApi(NO_ROWS, {
      facets: ({ request }) => ({ facets: request.fields.map((field) => ({ field, values: [], otherCount: 0 })) }),
    });
    const { result } = renderHook(
      () => ({
        source: useShowcaseDatasetSource("team-members", TeamMemberRowSchema),
        facets: useShowcaseDatasetFacets("team-members"),
      }),
      { wrapper: fake.Providers },
    );

    expect(await result.current.facets.facets({ match: { filter: null, search: "" }, fields: ["status"] }, {})).toMatchObject({
      ok: true,
    });
    expect(fake.facets.at(0)?.datasetId).toBe("team-members");
    expect(result.current.source.capabilities.sorting).toBe(true);
  });

  it("read a dataset in the API's order only, when its sheet names rows by position", () => {
    const fake = fakeShowcaseApi(NO_ROWS);
    const { result } = renderHook(() => useShowcaseDatasetSource("team-members", TeamMemberRowSchema, { fixedOrder: true }), {
      wrapper: fake.Providers,
    });

    expect(result.current.capabilities).toMatchObject({ sorting: false, filtering: false, search: false });
  });

  it("change a row through the API, and refuse a command the example cannot carry out", async () => {
    const fake = fakeShowcaseApi(NO_ROWS, { change: ({ rowId }) => (rowId === "RSK-9" ? "CONFLICT" : { rowId, version: 2 }) });
    const { result } = renderHook(() => useShowcaseRowCommands(closeRoute), { wrapper: fake.Providers });

    expect(await result.current.execute({ type: "close", commandId: "c1", rowId: "RSK-1" }, {})).toEqual({
      kind: "applied",
      commandId: "c1",
    });
    expect(fake.changes.at(0)).toEqual({
      datasetId: "risk-register",
      rowId: "RSK-1",
      change: { changes: { status: "closed" }, version: 1 },
    });
    expect(await result.current.execute({ type: "close", commandId: "c2", rowId: "RSK-9" }, {})).toMatchObject({
      kind: "conflict",
    });
    expect(await result.current.execute({ type: "close", commandId: "c3", rowId: "none" }, {})).toMatchObject({
      kind: "rejected",
    });
  });

  it("add, remove and change all matching rows through the API, alongside a change", async () => {
    const added: AskedAdd[] = [];
    const removed: AskedRemove[] = [];
    const matched: AskedChangeMatching[] = [];
    const fake = fakeShowcaseApi(NO_ROWS, {
      change: ({ rowId }) => ({ rowId, version: 3 }),
      add: (asked) => {
        added.push(asked);
        return { rowId: "RSK-61", version: 1 };
      },
      remove: (asked) => {
        removed.push(asked);
        return asked.version === 9 ? "CONFLICT" : "removed";
      },
      changeMatching: (asked) => {
        matched.push(asked);
        return { changed: 4 };
      },
    });
    const { result } = renderHook(() => useShowcaseRowCommands(TIDY_ROUTE), { wrapper: fake.Providers });

    expect(await result.current.execute({ type: "tidy", commandId: "t1", version: 2 }, {})).toEqual({
      kind: "applied",
      commandId: "t1",
    });
    expect(added).toEqual([{ datasetId: "risk-register", add: { values: { title: "New risk", tags: [] } } }]);
    expect(removed).toEqual([{ datasetId: "risk-register", rowId: "RSK-2", version: 2 }]);
    expect(matched).toEqual([
      { datasetId: "risk-register", change: { match: { filter: null, search: "open" }, changes: { status: "accepted" } } },
    ]);
    expect(fake.changes.at(0)?.change).toEqual({ changes: { owner: "Aina" }, version: null });
    expect(await result.current.execute({ type: "tidy", commandId: "t2", version: 9 }, {})).toMatchObject({
      kind: "conflict",
    });
    expect(await result.current.execute({ type: "tidy", commandId: "t3", version: null }, {})).toEqual({
      kind: "applied",
      commandId: "t3",
    });
    expect(removed.at(-1)).toEqual({ datasetId: "risk-register", rowId: "RSK-2", version: null });
  });

  it("move a row in a manual order through the API, and show a stale version as a conflict", async () => {
    const moves: AskedMove[] = [];
    const fake = fakeShowcaseApi(NO_ROWS, {
      move: (asked) => {
        moves.push(asked);
        return asked.move.version === 9 ? "CONFLICT" : { rowId: asked.rowId, version: 2 };
      },
    });
    const route = (command: MoveStep): readonly ShowcaseRowWrite[] => [
      { kind: "move", datasetId: "section-order", rowId: "s-3", beforeRowId: "s-1", version: command.version },
    ];
    const { result } = renderHook(() => useShowcaseRowCommands(route), { wrapper: fake.Providers });

    expect(await result.current.execute({ type: "move", commandId: "m1", version: 1 }, {})).toEqual({
      kind: "applied",
      commandId: "m1",
    });
    expect(moves).toEqual([{ datasetId: "section-order", rowId: "s-3", move: { beforeRowId: "s-1", version: 1 } }]);
    expect(await result.current.execute({ type: "move", commandId: "m2", version: 9 }, {})).toMatchObject({ kind: "conflict" });
  });

  it("wait for a dataset's description before rendering it", async () => {
    const fake = fakeShowcaseApi(NO_ROWS, { meta: (id) => (id === "risk-register" ? META : null) });
    /** Shows the dataset's row count. */
    function Total(): React.JSX.Element {
      return <p>{`${String(useShowcaseDatasetMeta("risk-register").total)} risks`}</p>;
    }
    render(
      <React.Suspense fallback="waiting">
        <Total />
      </React.Suspense>,
      { wrapper: fake.Providers },
    );

    expect(screen.getByText("waiting")).toBeDefined();
    await waitFor((): void => {
      expect(screen.getByText("12 risks")).toBeDefined();
    });
  });

  it("ask the API for a dataset's figures over its current rows, leaving out those with no value", async () => {
    const total: GridAnalyticsResult<ShowcaseRow> = {
      kind: "groups",
      rowCount: 3,
      childCount: 0,
      idField: "id",
      children: { kind: "rows", rows: [], nextCursor: null },
      total: {
        aggregates: [
          { measure: "sales", aggregator: "max", value: { kind: "money", currency: "MYR", minor: "1250" } },
          { measure: "score", aggregator: "average", value: { kind: "decimal", value: "2.5" } },
          { measure: "score", aggregator: "count", value: { kind: "count", value: 3 } },
          { measure: "score", aggregator: "min", value: { kind: "empty" } },
          { measure: "score", aggregator: "sum", value: { kind: "division-by-zero" } },
          { measure: "score", aggregator: "max", value: { kind: "error", code: "aggregator-failed", message: "No" } },
          { measure: "score", aggregator: "weightedAverage", value: { kind: "decimal", value: "2.75" } },
        ],
      },
    };
    const fake = fakeShowcaseApi(NO_ROWS, { analytics: () => total });
    const figures = [
      { field: "sales", aggregation: "max" },
      { field: "score", aggregation: "average" },
      { field: "score", aggregation: "count" },
      { field: "score", aggregation: "weightedAverage", weightField: "sales" },
    ] satisfies readonly ShowcaseDatasetFigure[];
    /** Shows the figures. */
    function Figures(): React.JSX.Element {
      return <p>{JSON.stringify([...useShowcaseDatasetFigures("risk-register", figures)])}</p>;
    }
    render(
      <React.Suspense fallback="waiting">
        <Figures />
      </React.Suspense>,
      { wrapper: fake.Providers },
    );

    await waitFor((): void => {
      expect(
        screen.getByText('[["sales:max",1250],["score:average",2.5],["score:count",3],["score:weightedAverage",2.75]]'),
      ).toBeDefined();
    });
    expect(fake.analyses.at(0)?.request).toMatchObject({ kind: "groups", levels: [], grandTotal: true });
    // A weighted figure names the field that weighs each row, once for its field.
    expect(fake.analyses.at(0)?.request).toMatchObject({
      measures: [
        { field: "sales", aggregations: ["max"] },
        { field: "score", aggregations: ["average", "count", "weightedAverage"], weightField: "sales" },
      ],
    });
    expect(figureKey({ field: "sales", aggregation: "max" })).toBe("sales:max");
  });
  it("read no figures from an answer without a grand total, or from a pivot", async () => {
    const SHOWN: GridMatch = { filter: null, search: "flood" };
    const empty: GridAnalyticsResult<ShowcaseRow> = {
      kind: "groups",
      rowCount: 0,
      childCount: 0,
      idField: "id",
      children: { kind: "rows", rows: [], nextCursor: null },
      total: null,
    };
    for (const answer of [empty, PIVOT]) {
      const fake = fakeShowcaseApi(NO_ROWS, { analytics: () => answer });
      /** Shows how many figures came back. */
      function Count(): React.JSX.Element {
        const figures = useShowcaseDatasetFigures("risk-register", [{ field: "score", aggregation: "sum" }], SHOWN);
        return <p>{`${String(figures.size)} figures`}</p>;
      }
      const view = render(
        <React.Suspense fallback="waiting">
          <Count />
        </React.Suspense>,
        { wrapper: fake.Providers },
      );
      await waitFor((): void => {
        expect(screen.getByText("0 figures")).toBeDefined();
      });
      // The figures are of the rows the match keeps.
      expect(fake.analyses.at(0)?.request.match).toEqual(SHOWN);
      view.unmount();
    }
  });
  it("read a field's values among the current rows from the API's groups, in English order, without the empty one", async () => {
    const group = (key: GridGroupKey): GridAnalyticsGroupRow<ShowcaseRow> => ({
      key,
      path: [key],
      conditions: [],
      rowCount: 1,
      childCount: 1,
      aggregates: [],
      children: null,
    });
    const grouped: GridAnalyticsResult<ShowcaseRow> = {
      kind: "groups",
      rowCount: 3,
      childCount: 3,
      idField: "id",
      total: null,
      children: {
        kind: "groups",
        groups: [group({ kind: "value", value: "zeta" }), group({ kind: "empty" }), group({ kind: "value", value: "Alpha" })],
        nextCursor: null,
      },
    };
    const flat: GridAnalyticsResult<ShowcaseRow> = { ...grouped, children: { kind: "rows", rows: [], nextCursor: null } };
    for (const [answer, shown] of [
      [grouped, "Alpha, zeta"],
      [flat, ""],
      [PIVOT, ""],
    ] satisfies [GridAnalyticsResult<ShowcaseRow>, string][]) {
      const fake = fakeShowcaseApi(NO_ROWS, { analytics: () => answer });
      /** Shows the values. */
      function Values(): React.JSX.Element {
        return <p data-testid="values">{useShowcaseDatasetValues("risk-register", "category").join(", ")}</p>;
      }
      const view = render(
        <React.Suspense fallback="waiting">
          <Values />
        </React.Suspense>,
        { wrapper: fake.Providers },
      );
      await waitFor((): void => {
        expect(screen.getByTestId("values").textContent).toBe(shown);
      });
      expect(fake.analyses.at(0)?.request).toMatchObject({ kind: "groups", levels: [{ field: "category", sort: [] }] });
      view.unmount();
    }
  });

  it("ask the API for the CSV of every matching row, in the columns it can name, with or without a signal", async () => {
    const asked: GridFileExportRequest[] = [];
    const fake = fakeShowcaseApi(NO_ROWS, {
      export: ({ datasetId, request }) => {
        asked.push(request);
        return `${datasetId}\r\nRSK-1`;
      },
    });
    const headers: ReadonlyMap<string, string> = new Map([["title", "Title"]]);
    const { result } = renderHook(() => useShowcaseDatasetExport("risk-register", headers), { wrapper: fake.Providers });
    const base = {
      format: "csv",
      query: {
        sorting: [],
        filter: null,
        search: "fire",
        pagination: { kind: "offset", pageIndex: 0, pageSize: 10 },
        grouping: [],
      },
      excludedIds: [],
      columnIds: ["title", "secret"],
      values: "formatted",
      formulas: "values",
      fileName: "Risks",
    } satisfies Omit<Parameters<ShowcaseDatasetExport>[0], "signal">;
    const signalled = await result.current({ ...base, signal: new AbortController().signal });
    const bare = await result.current({ ...base, signal: undefined });
    expect(signalled.file.name).toBe("Risks.csv");
    expect(new TextDecoder().decode(bare.file.bytes)).toBe("risk-register\r\nRSK-1");
    expect(asked.at(0)).toMatchObject({
      search: "fire",
      columns: [{ field: "title", header: "Title" }],
      format: "csv",
      title: "Risks",
    });

    const workbook = await result.current({ ...base, format: "xlsx", signal: undefined });
    expect(workbook.file).toMatchObject({
      name: "Risks.xlsx",
      mediaType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    expect(asked.at(2)).toMatchObject({ format: "xlsx" });
    await expect(result.current({ ...base, format: "json", signal: undefined })).rejects.toThrow(
      "The API does not write json files",
    );
    expect(asked).toHaveLength(3);
  });
});
