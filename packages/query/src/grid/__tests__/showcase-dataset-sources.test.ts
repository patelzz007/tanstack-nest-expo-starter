import {
  GridAnalyticsRequestSchema,
  GridFacetRequestSchema,
  type GridQuery,
  GridTreeQuerySchema,
  gridContract,
  type ShowcaseRow,
  ShowcaseRowAddSchema,
  ShowcaseRowChangeSchema,
  ShowcaseRowsChangeSchema,
  ShowcaseVisitBookingSchema,
  type ShowcaseJobsAdvanced,
  type ShowcaseVisitsBooked,
} from "@repo/contracts";
import { describe, expect, it } from "vite-plus/test";
import { z } from "zod";

import { clientConfig, FakeApi, failure, type ReceivedCall, success } from "../../../test/fake-api.js";
import { createApiClient } from "../../api-client.js";
import { createGridAnalyticsAdapter } from "../grid-analytics-adapter.js";
import { createGridCommandAdapter } from "../grid-command-adapter.js";
import { createGridFacetAdapter } from "../grid-facet-adapter.js";
import { createGridQueryAdapter } from "../grid-query-adapter.js";
import {
  showcaseDatasetAnalytics,
  showcaseDatasetFacets,
  showcaseDatasetSource,
  showcaseImportPreviewSource,
  showcaseRowAdd,
  showcaseRowChange,
  showcaseRowRemove,
  showcaseRowsChangeMatching,
  showcaseRowCopy,
  showcaseRowMove,
  showcaseJobRetry,
  showcaseJobsAdvance,
  showcaseRowRestore,
  showcaseVisitsBook,
  showcaseVisitsRelease,
  FIXED_ORDER_GRID_CAPABILITIES,
  showcaseCellsChange,
  showcaseWorkbookSheetSource,
} from "../showcase-dataset-sources.js";

const { showcaseDatasets } = gridContract;

const InvoiceSchema = z.object({ id: z.string(), amount: z.number() });

const QUERY: GridQuery = {
  sorting: [{ field: "amount", direction: "desc", nulls: "last" }],
  filter: null,
  search: "",
  pagination: { kind: "offset", pageIndex: 0, pageSize: 2 },
  grouping: [],
};

/** A fake of the datasets' endpoints, which remembers each call. */
function datasetsApi(rows: readonly ShowcaseRow[] = [{ id: "INV-2", amount: 200, extra: [1] }]): FakeApi {
  return new FakeApi((call: ReceivedCall) => {
    if (call.path.endsWith("/facets")) {
      const request = GridFacetRequestSchema.parse(call.body);
      return success(showcaseDatasets.facets, {
        facets: request.fields.map((field) => ({ field, values: [{ value: "high", count: 2 }], otherCount: 0 })),
      });
    }
    if (call.path.endsWith("/import/preview")) {
      return success(showcaseDatasets.importPreview, {
        headings: ["name"],
        mapping: ["name"],
        lineCount: 1,
        ready: [{ name: "Ada" }],
        page: { rows: [{ id: "line-2", line: 2, cells: ["Ada"], problem: null }], total: 1, nextCursor: null },
      });
    }
    if (call.path.endsWith("/analytics")) {
      return success(showcaseDatasets.analytics, {
        kind: "groups",
        rowCount: 1,
        childCount: 1,
        total: null,
        idField: "id",
        children: { kind: "rows", rows: [...rows], nextCursor: null },
      });
    }
    if (call.method === "PATCH") {
      const { changes } = ShowcaseRowChangeSchema.parse(call.body);
      if (changes["amount"] === -1)
        return failure("VALIDATION_FAILED", "The change is not valid", { "body.changes.amount": ["No"] });
      if (changes["amount"] === -2) return failure("CONFLICT", "This row changed since it was read");
      return success(showcaseDatasets.changeRow, { rowId: "INV-2", version: 2 });
    }
    if (GridTreeQuerySchema.safeParse(call.body).data?.parentId === "INV-1") {
      return success(showcaseDatasets.page, {
        rows: [...rows],
        total: 1,
        nextCursor: null,
        tree: [{ childCount: 0, matched: false }],
      });
    }
    return success(showcaseDatasets.page, { rows: [...rows], total: 1, nextCursor: null });
  });
}

describe("showcaseImportPreviewSource", () => {
  it("asks for a preview of the text under the mapping, with the grid's plain query, and answers its page of lines", async () => {
    const api = datasetsApi();
    const client = createApiClient(clientConfig(api));
    const mapped = createGridQueryAdapter(
      client,
      showcaseImportPreviewSource("import-customers", { text: "name\nAda", mapping: ["name", null] }),
    );
    const result = await mapped.load({ ...QUERY, parentId: "x", treeMatch: "subtree" }, {});

    expect(result).toEqual({
      ok: true,
      value: { rows: [{ id: "line-2", line: 2, cells: ["Ada"], problem: null }], total: 1, nextCursor: null },
    });
    expect(api.calls.at(0)).toMatchObject({
      method: "QUERY",
      path: "/showcase-datasets/import-customers/import/preview",
      body: { text: "name\nAda", mapping: ["name", null], query: QUERY },
    });
    const guessed = createGridQueryAdapter(
      client,
      showcaseImportPreviewSource("import-customers", { text: "name", mapping: null }),
    );
    await guessed.load(QUERY, {});
    expect(api.calls.at(1)).toMatchObject({ body: { text: "name", mapping: null } });
  });
});

describe("showcaseDatasetSource", () => {
  it("reads a page of the dataset named, with the grid query in the body, and parses its rows", async () => {
    const api = datasetsApi();
    const port = createGridQueryAdapter(
      createApiClient(clientConfig(api)),
      showcaseDatasetSource("invoice-manager", InvoiceSchema),
    );
    const result = await port.load(QUERY, {});

    expect(result).toEqual({ ok: true, value: { rows: [{ id: "INV-2", amount: 200 }], total: 1, nextCursor: null } });
    expect(port.capabilities).toMatchObject({ sorting: true, filtering: true, search: true });
    expect(api.calls.at(0)).toMatchObject({ method: "QUERY", path: "/showcase-datasets/invoice-manager", body: QUERY });
  });

  it("asks for one level of tree rows by its parent, and keeps each row's node", async () => {
    const api = datasetsApi();
    const port = createGridQueryAdapter(
      createApiClient(clientConfig(api)),
      showcaseDatasetSource("regional-store-pnl", InvoiceSchema),
    );
    const result = await port.load({ ...QUERY, parentId: "INV-1" }, {});

    expect(result).toEqual({
      ok: true,
      value: { rows: [{ id: "INV-2", amount: 200 }], total: 1, nextCursor: null, tree: [{ childCount: 0, matched: false }] },
    });
    expect(api.calls.at(0)).toMatchObject({ body: { ...QUERY, parentId: "INV-1" } });
  });

  it("gives the same rows for the same answer, so a peek never renders again", async () => {
    const port = createGridQueryAdapter(
      createApiClient(clientConfig(datasetsApi())),
      showcaseDatasetSource("invoice-manager", InvoiceSchema),
    );
    await port.load(QUERY, {});

    expect(port.peek(QUERY)).toBe(port.peek(QUERY));
  });

  it("keeps the options it is given", () => {
    expect(showcaseDatasetSource("audit-log", InvoiceSchema, { prefetchNext: false }).prefetchNext).toBe(false);
  });

  it("reads a set of SLOs under the what-if it is given, in the address", async () => {
    const api = datasetsApi();
    const source = showcaseDatasetSource("slo-reliability-index", InvoiceSchema, { whatIf: { objective: 99.9, window: "7d" } });
    const port = createGridQueryAdapter(createApiClient(clientConfig(api)), source);
    await port.load(QUERY, {});

    expect(api.calls.at(0)).toMatchObject({
      path: "/showcase-datasets/slo-reliability-index?objective=99.9&window=7d",
      body: QUERY,
    });
    expect(Object.keys(source)).not.toContain("whatIf");
  });
});

describe("a tree's match mode", () => {
  it("reads every level with the treeMatch it is given", async () => {
    const api = datasetsApi();
    const source = showcaseDatasetSource("wholesale-onboarding", InvoiceSchema, { treeMatch: "subtree" });
    const port = createGridQueryAdapter(createApiClient(clientConfig(api)), source);
    await port.load({ ...QUERY, parentId: "app-1" }, {});

    expect(api.calls.at(0)).toMatchObject({ body: { ...QUERY, parentId: "app-1", treeMatch: "subtree" } });
    expect(Object.keys(source)).not.toContain("treeMatch");
  });
});

describe("preload", () => {
  it("starts one read per query, and has nothing to wait for once the page is held", async () => {
    const api = datasetsApi();
    const port = createGridQueryAdapter(
      createApiClient(clientConfig(api)),
      showcaseDatasetSource("invoice-manager", InvoiceSchema),
    );
    const first = port.preload(QUERY);

    expect(port.preload(QUERY)).toBe(first);
    await first;
    expect(api.calls).toHaveLength(1);
    expect(port.peek(QUERY)?.rows).toEqual([{ id: "INV-2", amount: 200 }]);
    expect(port.preload(QUERY)).toBeNull();
  });

  it("has nothing to wait for when the read failed, so a server render does not try forever", async () => {
    const api = new FakeApi(() => failure("NOT_FOUND", "This dataset does not exist"));
    const port = createGridQueryAdapter(createApiClient(clientConfig(api)), showcaseDatasetSource("nope", InvoiceSchema));
    await port.preload(QUERY);

    expect(port.peek(QUERY)).toBeNull();
    expect(port.preload(QUERY)).toBeNull();
  });
});

describe("showcaseDatasetFacets", () => {
  it("counts the values of the dataset named", async () => {
    const api = datasetsApi();
    const port = createGridFacetAdapter(createApiClient(clientConfig(api)), showcaseDatasetFacets("invoice-manager"));
    const result = await port.facets({ match: { filter: null, search: "" }, fields: ["risk"] }, {});

    expect(result).toEqual({
      ok: true,
      value: { facets: [{ field: "risk", values: [{ value: "high", count: 2 }], otherCount: 0 }] },
    });
    expect(api.calls.at(0)?.path).toBe("/showcase-datasets/invoice-manager/facets");
  });
});

describe("showcaseDatasetAnalytics", () => {
  it("groups the dataset named on the server, with the request in the body", async () => {
    const api = datasetsApi();
    const port = createGridAnalyticsAdapter(createApiClient(clientConfig(api)), showcaseDatasetAnalytics("invoice-manager"));
    const request = GridAnalyticsRequestSchema.parse({
      kind: "groups",
      match: { filter: null, search: "" },
      levels: [],
      measures: [],
      rowSorting: [],
      grandTotal: false,
      expansion: { default: "collapsed", except: [] },
      pageSizes: [50],
      groupPageSizes: [],
      cursors: [],
    });
    const result = await port.analyse(request, {});

    expect(result).toMatchObject({ ok: true, value: { kind: "groups", children: { rows: [{ id: "INV-2", amount: 200 }] } } });
    expect(api.calls.at(0)).toMatchObject({ method: "QUERY", path: "/showcase-datasets/invoice-manager/analytics" });
  });
});

describe("showcaseRowChange", () => {
  interface EditAmount {
    readonly type: "edit-amount";
    readonly commandId: string;
    readonly amount: number;
  }

  /** A command port that changes row INV-2's amount. */
  const portOf = (api: FakeApi) =>
    createGridCommandAdapter<EditAmount>(createApiClient(clientConfig(api)), (calls, command) => [
      showcaseRowChange(calls, {
        datasetId: "invoice-manager",
        rowId: "INV-2",
        columnId: "amount",
        changes: { amount: command.amount },
        version: 1,
      }),
    ]);

  it("patches the row with the fields and the version the editor saw", async () => {
    const api = datasetsApi();

    expect(await portOf(api).execute({ type: "edit-amount", commandId: "c-5", amount: 5 }, {})).toEqual({
      kind: "applied",
      commandId: "c-5",
    });
    expect(api.calls.at(0)).toMatchObject({
      method: "PATCH",
      path: "/showcase-datasets/invoice-manager/rows/INV-2",
      body: { changes: { amount: 5 }, version: 1 },
    });
  });

  it("reports a refused field on its column, and a 409 as a conflict", async () => {
    const port = portOf(datasetsApi());

    expect(await port.execute({ type: "edit-amount", commandId: "c--1", amount: -1 }, {})).toMatchObject({
      kind: "rejected",
      issues: [{ rowId: "INV-2", columnId: "amount", message: "No" }],
    });
    expect(await port.execute({ type: "edit-amount", commandId: "c--2", amount: -2 }, {})).toMatchObject({ kind: "conflict" });
  });

  it("names only the row when the change edits no one cell", async () => {
    const api = datasetsApi();
    const port = createGridCommandAdapter<EditAmount>(createApiClient(clientConfig(api)), (calls, command) => [
      showcaseRowChange(calls, {
        datasetId: "invoice-manager",
        rowId: "INV-2",
        changes: { amount: command.amount },
        version: null,
      }),
    ]);

    expect(await port.execute({ type: "edit-amount", commandId: "c--2", amount: -2 }, {})).toMatchObject({
      kind: "conflict",
      conflicts: [{ rowId: "INV-2", columnId: null }],
    });
  });
});

describe("adding, removing and changing all matching rows", () => {
  interface Tidy {
    readonly type: "tidy";
    readonly commandId: string;
    readonly title: string;
    readonly version: number | null;
  }

  /** A fake of the writes: a title "bad" is refused on its field, a version 9 is stale, and all else succeeds. */
  function writesApi(): FakeApi {
    return new FakeApi((call: ReceivedCall) => {
      if (call.method === "POST") {
        const { values } = ShowcaseRowAddSchema.parse(call.body);
        if (values["title"] === "bad")
          return failure("VALIDATION_FAILED", "The row is not valid", { "body.values.title": ["No"] });
        return success(showcaseDatasets.addRow, { rowId: "INV-81", version: 1 });
      }
      if (call.method === "DELETE") {
        if (call.path.endsWith("version=9")) return failure("CONFLICT", "This row changed since it was read");
        return success(showcaseDatasets.removeRow, { rowId: "INV-2" });
      }
      const { changes } = ShowcaseRowsChangeSchema.parse(call.body);
      if (changes["title"] === "bad")
        return failure("VALIDATION_FAILED", "The change is not valid", { "body.changes.title": ["No"] });
      return success(showcaseDatasets.changeMatching, { changed: 3 });
    });
  }

  /** A command port that adds a row, removes INV-2 and retitles every open row, in one command. */
  const portOf = (api: FakeApi) =>
    createGridCommandAdapter<Tidy>(createApiClient(clientConfig(api)), (calls, command) => [
      showcaseRowAdd(calls, {
        datasetId: "invoice-manager",
        values: { title: command.title, tags: ["new"] },
        draftId: "draft-1",
      }),
      showcaseRowRemove(calls, { datasetId: "invoice-manager", rowId: "INV-2", version: command.version }),
      showcaseRowsChangeMatching(calls, {
        datasetId: "invoice-manager",
        match: { filter: null, search: "open" },
        changes: { title: command.title },
        ...(command.version === null ? {} : { confirmed: { match: { filter: null, search: "" }, count: 2 } }),
      }),
    ]);

  it("posts the row, deletes at the version seen or at none, and patches every match", async () => {
    const api = writesApi();
    const port = portOf(api);

    expect(await port.execute({ type: "tidy", commandId: "c-1", title: "Done", version: 2 }, {})).toEqual({
      kind: "applied",
      commandId: "c-1",
    });
    expect(await port.execute({ type: "tidy", commandId: "c-2", title: "Done", version: null }, {})).toEqual({
      kind: "applied",
      commandId: "c-2",
    });
    expect(api.calls.map(({ method, path, body }) => ({ method, path, body }))).toEqual([
      { method: "POST", path: "/showcase-datasets/invoice-manager/rows", body: { values: { title: "Done", tags: ["new"] } } },
      { method: "DELETE", path: "/showcase-datasets/invoice-manager/rows/INV-2?version=2", body: undefined },
      {
        method: "PATCH",
        path: "/showcase-datasets/invoice-manager/rows",
        body: {
          match: { filter: null, search: "open" },
          changes: { title: "Done" },
          confirmed: { match: { filter: null, search: "" }, count: 2 },
        },
      },
      { method: "POST", path: "/showcase-datasets/invoice-manager/rows", body: { values: { title: "Done", tags: ["new"] } } },
      { method: "DELETE", path: "/showcase-datasets/invoice-manager/rows/INV-2", body: undefined },
      {
        method: "PATCH",
        path: "/showcase-datasets/invoice-manager/rows",
        body: { match: { filter: null, search: "open" }, changes: { title: "Done" } },
      },
    ]);
  });

  it("shows a refused field of the added row on the draft, a stale removal as a conflict, and a refused bulk change on no row", async () => {
    const port = portOf(writesApi());

    expect(await port.execute({ type: "tidy", commandId: "c-3", title: "bad", version: null }, {})).toMatchObject({
      kind: "rejected",
      issues: [{ rowId: "draft-1", columnId: "title", message: "No" }],
    });
    expect(await port.execute({ type: "tidy", commandId: "c-4", title: "Done", version: 9 }, {})).toMatchObject({
      kind: "conflict",
      conflicts: [{ rowId: "INV-2", columnId: null }],
    });
  });
});

describe("booking a visit plan's visits and releasing them", () => {
  interface Plan {
    readonly type: "book" | "release";
    readonly commandId: string;
    readonly count: number;
  }

  /** A fake of the visit commands: a booking confirmed at 3 sites is stale; all else succeeds. */
  function visitsApi(): FakeApi {
    return new FakeApi((call: ReceivedCall) => {
      if (call.path.endsWith("/visits/release")) return success(showcaseDatasets.releaseVisits, { released: 1 });
      const { target } = ShowcaseVisitBookingSchema.parse(call.body);
      if (target.kind === "all-matching" && target.count === 3)
        return failure("CONFLICT", "3 rows were confirmed, but 2 match now");
      return success(showcaseDatasets.bookVisits, { visits: [{ rowId: "SITE-001", day: "2026-12-29" }] });
    });
  }

  it("posts the booking, tells what it booked, posts the release, and reports a stale count as a conflict", async () => {
    const api = visitsApi();
    const booked: ShowcaseVisitsBooked[] = [];
    const port = createGridCommandAdapter<Plan>(createApiClient(clientConfig(api)), (calls, command) => [
      command.type === "book"
        ? showcaseVisitsBook(calls, {
            datasetId: "service-visit-planner",
            target: { kind: "all-matching", match: { filter: null, search: "" }, excludedRowIds: [], count: command.count },
            onBooked: (answer): void => {
              booked.push(answer);
            },
          })
        : showcaseVisitsRelease(calls, {
            datasetId: "service-visit-planner",
            visits: [{ rowId: "SITE-001", day: "2026-12-29" }],
          }),
    ]);

    expect(await port.execute({ type: "book", commandId: "b-1", count: 2 }, {})).toEqual({ kind: "applied", commandId: "b-1" });
    expect(booked).toEqual([{ visits: [{ rowId: "SITE-001", day: "2026-12-29" }] }]);
    expect(await port.execute({ type: "release", commandId: "r-1", count: 0 }, {})).toEqual({
      kind: "applied",
      commandId: "r-1",
    });
    expect(await port.execute({ type: "book", commandId: "b-2", count: 3 }, {})).toMatchObject({ kind: "conflict" });
    expect(api.calls.map(({ method, path }) => `${method} ${path}`)).toEqual([
      "POST /showcase-datasets/service-visit-planner/visits/book",
      "POST /showcase-datasets/service-visit-planner/visits/release",
      "POST /showcase-datasets/service-visit-planner/visits/book",
    ]);
  });
});

describe("ticking a job queue and retrying a failed job", () => {
  it("posts the tick and the retry with no body, tells what the tick changed, and shows a refused retry on its row", async () => {
    const advanced: ShowcaseJobsAdvanced[] = [];
    const api = new FakeApi((call: ReceivedCall) =>
      call.path.includes("j-5")
        ? failure("VALIDATION_FAILED", "Only a failed job can be retried")
        : call.path.endsWith("advance")
          ? success(showcaseDatasets.advanceJobs, { jobs: [{ rowId: "j-1", version: 2 }] })
          : success(showcaseDatasets.retryJob, { rowId: "j-4", version: 2 }),
    );
    const port = createGridCommandAdapter<{
      readonly type: "tick" | "retry";
      readonly commandId: string;
      readonly rowId: string;
    }>(createApiClient(clientConfig(api)), (calls, command) => [
      command.type === "tick"
        ? showcaseJobsAdvance(calls, {
            datasetId: "background-jobs",
            onAdvanced: (answer): void => {
              advanced.push(answer);
            },
          })
        : showcaseJobRetry(calls, { datasetId: "background-jobs", rowId: command.rowId }),
    ]);

    expect(await port.execute({ type: "tick", commandId: "t-1", rowId: "" }, {})).toEqual({ kind: "applied", commandId: "t-1" });
    expect(advanced).toEqual([{ jobs: [{ rowId: "j-1", version: 2 }] }]);
    expect(await port.execute({ type: "retry", commandId: "r-1", rowId: "j-4" }, {})).toEqual({
      kind: "applied",
      commandId: "r-1",
    });
    expect(await port.execute({ type: "retry", commandId: "r-2", rowId: "j-5" }, {})).toMatchObject({
      kind: "rejected",
      issues: [{ rowId: "j-5", columnId: null, message: "Only a failed job can be retried" }],
    });
    expect(api.calls.map(({ method, path, body }) => ({ method, path, body }))).toEqual([
      { method: "POST", path: "/showcase-datasets/background-jobs/jobs/advance", body: undefined },
      { method: "POST", path: "/showcase-datasets/background-jobs/jobs/j-4/retry", body: undefined },
      { method: "POST", path: "/showcase-datasets/background-jobs/jobs/j-5/retry", body: undefined },
    ]);
  });
});

describe("copying a row and restoring a removed one", () => {
  it("sends where a copy or an added row goes: right after a row, or first", async () => {
    const api = new FakeApi(() => success(showcaseDatasets.copyRow, { rowId: "s-21", version: 1 }));
    const port = createGridCommandAdapter<{ readonly type: "place"; readonly commandId: string }>(
      createApiClient(clientConfig(api)),
      (calls) => [
        showcaseRowCopy(calls, { datasetId: "document-sections", rowId: "s-1", changes: { header: "Copy" }, afterRowId: "s-1" }),
        showcaseRowAdd(calls, { datasetId: "document-sections", values: { header: "Top" }, draftId: "d-1", afterRowId: null }),
      ],
    );

    expect(await port.execute({ type: "place", commandId: "p-1" }, {})).toEqual({ kind: "applied", commandId: "p-1" });
    expect(api.calls.map(({ body }) => body)).toEqual([
      { changes: { header: "Copy" }, afterRowId: "s-1" },
      { values: { header: "Top" }, afterRowId: null },
    ]);
  });

  it("posts the copy with its changes and the restore with no body, and shows a missing row on it", async () => {
    const api = new FakeApi((call: ReceivedCall) =>
      call.path.includes("CMP-9")
        ? failure("NOT_FOUND", "This row does not exist")
        : success(showcaseDatasets.copyRow, { rowId: "CMP-049", version: 1 }),
    );
    const port = createGridCommandAdapter<{ readonly type: "undo"; readonly commandId: string; readonly rowId: string }>(
      createApiClient(clientConfig(api)),
      (calls, command) => [
        showcaseRowCopy(calls, { datasetId: "ad-campaign-performance", rowId: command.rowId, changes: { status: "draft" } }),
        showcaseRowRestore(calls, { datasetId: "ad-campaign-performance", rowId: command.rowId }),
      ],
    );

    expect(await port.execute({ type: "undo", commandId: "u-1", rowId: "CMP-001" }, {})).toEqual({
      kind: "applied",
      commandId: "u-1",
    });
    expect(api.calls.map(({ method, path, body }) => ({ method, path, body }))).toEqual([
      {
        method: "POST",
        path: "/showcase-datasets/ad-campaign-performance/rows/CMP-001/copy",
        body: { changes: { status: "draft" } },
      },
      { method: "POST", path: "/showcase-datasets/ad-campaign-performance/rows/CMP-001/restore", body: undefined },
    ]);
    expect(await port.execute({ type: "undo", commandId: "u-2", rowId: "CMP-9" }, {})).toMatchObject({
      kind: "rejected",
      issues: [
        { rowId: "CMP-9", columnId: null, message: "This row does not exist" },
        { rowId: "CMP-9", columnId: null, message: "This row does not exist" },
      ],
    });
  });
});

describe("moving a row in a manual order", () => {
  it("posts the row to go before and the version seen, and shows a stale version as a conflict", async () => {
    const api = new FakeApi((call: ReceivedCall) =>
      call.path.includes("s-9")
        ? failure("CONFLICT", "This row changed since it was read. Read it again and retry")
        : success(showcaseDatasets.moveRow, { rowId: "s-3", version: 2 }),
    );
    const port = createGridCommandAdapter<{ readonly type: "move"; readonly commandId: string; readonly rowId: string }>(
      createApiClient(clientConfig(api)),
      (calls, command) => [
        showcaseRowMove(calls, { datasetId: "section-order", rowId: command.rowId, beforeRowId: "s-1", version: 1 }),
      ],
    );

    expect(await port.execute({ type: "move", commandId: "m-1", rowId: "s-3" }, {})).toEqual({
      kind: "applied",
      commandId: "m-1",
    });
    expect(api.calls.map(({ method, path, body }) => ({ method, path, body }))).toEqual([
      { method: "POST", path: "/showcase-datasets/section-order/rows/s-3/move", body: { beforeRowId: "s-1", version: 1 } },
    ]);
    expect(await port.execute({ type: "move", commandId: "m-2", rowId: "s-9" }, {})).toMatchObject({ kind: "conflict" });
  });
});

describe("a workbook's sheet", () => {
  it("reads the sheet's rows in its order, never sorted, filtered or searched, each parsed once per answer", async () => {
    const api = new FakeApi(() =>
      success(showcaseDatasets.workbookSheet, { rows: [{ id: "q-1", total: "=B1*C1" }], total: 7, nextCursor: null }),
    );
    const RowSchema = z.object({ id: z.string(), total: z.string() });
    const source = showcaseWorkbookSheetSource("quote-lines", "quote", RowSchema);
    const port = createGridQueryAdapter(createApiClient(clientConfig(api)), source);

    expect(source.capabilities).toBe(FIXED_ORDER_GRID_CAPABILITIES);
    expect(FIXED_ORDER_GRID_CAPABILITIES).toMatchObject({ sorting: false, filtering: false, search: false, totals: true });
    const sorting: GridQuery["sorting"] = [{ field: "total", direction: "asc", nulls: "last" }];
    const asked: GridQuery = { ...QUERY, sorting, search: "x" };
    expect(await port.load(asked, {})).toEqual({
      ok: true,
      value: { rows: [{ id: "q-1", total: "=B1*C1" }], total: 7, nextCursor: null },
    });
    expect(api.calls.at(0)).toMatchObject({
      method: "QUERY",
      path: "/showcase-datasets/quote-lines/workbook/quote",
      body: { sorting: [], filter: null, search: "" },
    });
    const answer = { rows: [{ id: "q-1", total: "=1" }], total: 1, nextCursor: null };
    expect(source.page(answer)).toBe(source.page(answer));
  });

  it("sets a save's cells in one change, a refusal of a single cell shown on it", async () => {
    const api = new FakeApi((call: ReceivedCall) =>
      JSON.stringify(call.body).includes("nowhere")
        ? failure("VALIDATION_FAILED", 'The sheet has no cell in row "nowhere", column "total"')
        : success(showcaseDatasets.changeCells, { changed: 2 }),
    );
    const port = createGridCommandAdapter<{
      readonly type: "save";
      readonly commandId: string;
      readonly rowId: string;
      readonly many: boolean;
    }>(createApiClient(clientConfig(api)), (calls, command) => [
      showcaseCellsChange(calls, {
        datasetId: "quote-lines",
        sheetId: "quote",
        changes: command.many
          ? [
              { rowId: command.rowId, columnId: "total", value: "=B4*C4" },
              { rowId: command.rowId, columnId: "quantity", value: null },
            ]
          : [{ rowId: command.rowId, columnId: "total", value: 3 }],
      }),
    ]);

    expect(await port.execute({ type: "save", commandId: "s-1", rowId: "q-4", many: true }, {})).toEqual({
      kind: "applied",
      commandId: "s-1",
    });
    expect(api.calls.at(0)).toMatchObject({
      method: "PATCH",
      path: "/showcase-datasets/quote-lines/workbook/quote/cells",
      body: {
        changes: [
          { rowId: "q-4", columnId: "total", value: "=B4*C4" },
          { rowId: "q-4", columnId: "quantity", value: null },
        ],
      },
    });
    expect(await port.execute({ type: "save", commandId: "s-2", rowId: "nowhere", many: false }, {})).toMatchObject({
      kind: "rejected",
      issues: [{ rowId: "nowhere", columnId: "total", message: 'The sheet has no cell in row "nowhere", column "total"' }],
    });
    expect(await port.execute({ type: "save", commandId: "s-3", rowId: "nowhere", many: true }, {})).toMatchObject({
      kind: "rejected",
      reason: 'The sheet has no cell in row "nowhere", column "total"',
      issues: [],
    });
  });
});
