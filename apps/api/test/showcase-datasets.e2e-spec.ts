import {
  type GridAnalyticsGroupRow,
  type GridAnalyticsResult,
  type GridQuery,
  gridContract,
  parseOutput,
  type ShowcaseRow,
} from "@repo/contracts";
import ExcelJS from "exceljs";
import { z } from "zod";

import { errorOf, send, startApp, type TestApp } from "./support/test-app.js";

const { showcaseDatasets } = gridContract;

/** A query of the first page of 10 rows, with these parts replaced. */
function gridQuery(parts: Partial<GridQuery> = {}): GridQuery {
  return {
    sorting: [],
    filter: null,
    search: "",
    pagination: { kind: "offset", pageIndex: 0, pageSize: 10 },
    grouping: [],
    ...parts,
  };
}

/** A value as the JSON a request carries. */
function json(value: object): z.core.util.JSONType {
  return z.json().parse(JSON.parse(JSON.stringify(value)));
}

describe("the showcase datasets (e2e)", () => {
  let server: TestApp;

  beforeAll(async () => {
    server = await startApp();
  });

  afterAll(async () => {
    await server.app.close();
  });

  /** Sends a request to a path of the datasets. */
  const call = (path: string, method: string, body?: object): ReturnType<typeof send> =>
    send(`${server.origin}/showcase-datasets/${path}`, method, body === undefined ? undefined : json(body));

  describe("QUERY /showcase-datasets/:id", () => {
    it("reads a tree one level at a time, a search keeping the chapters above a nested match", async () => {
      const top = parseOutput(showcaseDatasets.page, (await call("proposal-outline", "QUERY", gridQuery())).json);
      expect(top.rows.map((row) => row["id"])).toEqual(["approach", "front", "pricing"]);
      expect(top.tree?.map(({ childCount }) => childCount)).toEqual([2, 3, 0]);

      const searched = parseOutput(
        showcaseDatasets.page,
        (await call("proposal-outline", "QUERY", gridQuery({ search: "API" }))).json,
      );
      expect(searched.rows.map((row) => row["id"])).toEqual(["approach"]);
      expect(searched.tree).toEqual([{ childCount: 1, matched: false }]);

      const nested = parseOutput(
        showcaseDatasets.page,
        (await call("proposal-outline", "QUERY", { ...gridQuery({ search: "API" }), parentId: "approach-architecture" })).json,
      );
      expect(nested.rows.map((row) => row["title"])).toEqual(["API documentation"]);
      expect(nested.tree).toEqual([{ childCount: 0, matched: true }]);
    });

    it("shows every row under a chapter the search finds, under treeMatch subtree, and counts the rows shown", async () => {
      const search = { ...gridQuery({ search: "Technical approach" }), treeMatch: "subtree" };
      const top = parseOutput(showcaseDatasets.page, (await call("proposal-outline", "QUERY", search)).json);
      expect(top.rows.map((row) => row["id"])).toEqual(["approach"]);
      expect(top.tree).toEqual([{ childCount: 2, matched: true }]);
      const under = parseOutput(
        showcaseDatasets.page,
        (await call("proposal-outline", "QUERY", { ...search, parentId: "approach" })).json,
      );
      expect(under.rows.map((row) => row["id"]).toSorted()).toEqual(["approach-architecture", "approach-design"]);

      const counted = parseOutput(
        showcaseDatasets.analytics,
        (
          await call("proposal-outline/analytics", "QUERY", {
            kind: "groups",
            match: { filter: null, search: "Technical approach", treeMatch: "subtree" },
            levels: [],
            measures: [],
            rowSorting: [],
            grandTotal: false,
            expansion: { default: "collapsed", except: [] },
            pageSizes: [1],
            groupPageSizes: [],
            cursors: [],
          })
        ).json,
      );
      // The chapter, its two sections and the two under its architecture.
      expect(counted.kind === "groups" ? counted.rowCount : 0).toBe(5);
    });

    it("refuses a parent asked of a dataset that is no tree", async () => {
      const reply = await call("team-members", "QUERY", { ...gridQuery(), parentId: "someone" });

      expect(reply.status).toBe(400);
      expect(errorOf(reply).fieldErrors).toEqual({ "body.parentId": ["These rows form no tree"] });
    });

    it("sorts, filters, searches and pages a dataset on the server, with the total of the matches", async () => {
      const reply = await call("invoice-manager", "QUERY", {
        ...gridQuery({ sorting: [{ field: "balanceMyr", direction: "desc", nulls: "last" }] }),
        filter: {
          kind: "group",
          combinator: "and",
          children: [{ kind: "condition", field: "risk", operator: "eq", value: "high" }],
        },
      });
      const page = parseOutput(showcaseDatasets.page, reply.json);
      const balances = page.rows.map((row) => z.number().parse(row["balanceMyr"]));

      expect(reply.status).toBe(200);
      expect(page.total).toBeGreaterThan(0);
      expect(page.rows.every((row) => row["risk"] === "high")).toBe(true);
      expect(balances).toEqual(balances.toSorted((left, right) => right - left));
    });

    it("searches the dataset's text fields, whatever the capitals", async () => {
      const all = parseOutput(
        showcaseDatasets.page,
        (await call("team-members", "QUERY", gridQuery({ pagination: { kind: "offset", pageIndex: 0, pageSize: 1 } }))).json,
      );
      const name = z.string().parse(all.rows.at(0)?.["name"]);
      const found = parseOutput(
        showcaseDatasets.page,
        (await call("team-members", "QUERY", gridQuery({ search: name.toUpperCase() }))).json,
      );

      expect(found.rows.map((row) => row["name"])).toContain(name);
    });

    it("filters a list field by any of its values, and searches inside the lists", async () => {
      const condition = { kind: "condition", field: "projects", operator: "in", values: ["Payroll", "Supplier portal"] };
      const filtered = parseOutput(
        showcaseDatasets.page,
        (
          await call("resource-planning", "QUERY", {
            ...gridQuery({ pagination: { kind: "offset", pageIndex: 0, pageSize: 50 } }),
            filter: { kind: "group", combinator: "and", children: [condition] },
          })
        ).json,
      );
      const found = parseOutput(
        showcaseDatasets.page,
        (
          await call(
            "resource-planning",
            "QUERY",
            gridQuery({ search: "PORTAL", pagination: { kind: "offset", pageIndex: 0, pageSize: 50 } }),
          )
        ).json,
      );
      const projectsOf = (row: Record<string, z.core.util.JSONType>): string[] => z.array(z.string()).parse(row["projects"]);

      expect(filtered.total).toBe(23);
      expect(
        filtered.rows.every((row) => projectsOf(row).some((project) => project === "Payroll" || project === "Supplier portal")),
      ).toBe(true);
      expect(found.total).toBe(11);
      expect(found.rows.every((row) => projectsOf(row).includes("Supplier portal"))).toBe(true);
    });

    it("filters a date field by calendar day and sorts it by date", async () => {
      const reply = await call("risk-register", "QUERY", {
        ...gridQuery({
          sorting: [{ field: "reviewDue", direction: "desc", nulls: "last" }],
          pagination: { kind: "offset", pageIndex: 0, pageSize: 50 },
        }),
        filter: {
          kind: "group",
          combinator: "and",
          children: [{ kind: "condition", field: "reviewDue", operator: "between", from: "2027-01-01", to: "2027-01-31" }],
        },
      });
      const page = parseOutput(showcaseDatasets.page, reply.json);
      const days = page.rows.map((row) => z.iso.date().parse(row["reviewDue"]));
      const refused = await call("risk-register", "QUERY", {
        ...gridQuery(),
        filter: {
          kind: "group",
          combinator: "and",
          children: [{ kind: "condition", field: "reviewDue", operator: "lt", value: "17 January" }],
        },
      });

      expect(page.total).toBe(13);
      expect(days.every((day) => day >= "2027-01-01" && day <= "2027-01-31")).toBe(true);
      expect(days).toEqual(days.toSorted().toReversed());
      expect(refused.status).toBe(400);
      expect(errorOf(refused).fieldErrors).toEqual({
        "body.filter.children.0.value": ["The column reviewDue holds date values"],
      });
    });

    it("searches a choice field, such as a status", async () => {
      const found = parseOutput(
        showcaseDatasets.page,
        (
          await call(
            "risk-register",
            "QUERY",
            gridQuery({ search: "Mitigat", pagination: { kind: "offset", pageIndex: 0, pageSize: 50 } }),
          )
        ).json,
      );

      expect(found.total).toBe(17);
      expect(found.rows.every((row) => row["status"] === "mitigating")).toBe(true);
    });

    it("serves each size of a dataset under its own id", async () => {
      const whole = parseOutput(showcaseDatasets.page, (await call("team-members", "QUERY", gridQuery())).json);
      const larger = parseOutput(showcaseDatasets.page, (await call("team-members-200", "QUERY", gridQuery())).json);

      expect(whole.total).toBe(60);
      expect(larger.total).toBe(200);
      expect(larger.rows.slice(0, 10)).toEqual(whole.rows.slice(0, 10));
    });

    it("pages a generated dataset by cursor", async () => {
      const query = gridQuery({
        sorting: [{ field: "at", direction: "desc", nulls: "last" }],
        pagination: { kind: "cursor", cursor: null, pageSize: 50 },
      });
      const first = parseOutput(showcaseDatasets.page, (await call("audit-log", "QUERY", query)).json);
      const second = parseOutput(
        showcaseDatasets.page,
        (await call("audit-log", "QUERY", { ...query, pagination: { kind: "cursor", cursor: first.nextCursor, pageSize: 50 } }))
          .json,
      );

      expect(first.total).toBe(100_000);
      expect(first.rows.at(0)?.["id"]).toBe("EVT-0000001");
      expect(second.rows.at(0)?.["id"]).toBe("EVT-0000051");
    });

    it("answers a dataset that does not exist with NOT_FOUND", async () => {
      const reply = await call("no-such-dataset", "QUERY", gridQuery());

      expect(reply.status).toBe(404);
      expect(errorOf(reply).code).toBe("NOT_FOUND");
    });

    it("refuses a field the dataset does not list, naming where the request used it", async () => {
      const reply = await call(
        "invoice-manager",
        "QUERY",
        gridQuery({ sorting: [{ field: "secret", direction: "asc", nulls: "last" }] }),
      );

      expect(reply.status).toBe(400);
      expect(errorOf(reply)).toMatchObject({
        code: "VALIDATION_FAILED",
        fieldErrors: { "body.sorting.0.field": [expect.any(String)] },
      });
    });

    it("refuses an id that is not a dataset id and a query beyond the contract's limits", async () => {
      const badId = await call("Invoice_Manager", "QUERY", gridQuery());
      const tooLarge = await call(
        "invoice-manager",
        "QUERY",
        gridQuery({ pagination: { kind: "offset", pageIndex: 0, pageSize: 100_000 } }),
      );

      expect(badId.status).toBe(400);
      expect(tooLarge.status).toBe(400);
      expect(errorOf(tooLarge).code).toBe("VALIDATION_FAILED");
    });
  });

  describe("QUERY /showcase-datasets/:id/facets", () => {
    it("counts a facetable field among the matching rows", async () => {
      const reply = await call("invoice-manager/facets", "QUERY", { match: { filter: null, search: "" }, fields: ["risk"] });
      const { facets } = parseOutput(showcaseDatasets.facets, reply.json);
      const counted = facets.at(0)?.values.reduce((sum, { count }) => sum + count, 0);

      expect(facets.at(0)?.field).toBe("risk");
      expect(counted).toBe(120);
    });

    it("counts each value of a list field once per row", async () => {
      const reply = await call("resource-planning/facets", "QUERY", {
        match: { filter: null, search: "" },
        fields: ["projects"],
      });
      const { facets } = parseOutput(showcaseDatasets.facets, reply.json);

      expect(facets.at(0)?.values.slice(0, 2)).toEqual([
        { value: "Payroll", count: 15 },
        { value: "Loyalty app", count: 13 },
      ]);
      expect(facets.at(0)?.values.reduce((sum, { count }) => sum + count, 0)).toBe(77);
    });

    it("refuses a field that cannot be counted", async () => {
      const reply = await call("invoice-manager/facets", "QUERY", { match: { filter: null, search: "" }, fields: ["amount"] });

      expect(reply.status).toBe(400);
      expect(errorOf(reply).fieldErrors).toEqual({ "body.fields": ["No column amount can be counted"] });
    });
  });

  describe("QUERY /showcase-datasets/:id/analytics", () => {
    /** A grouped view of the invoices by risk, with the sum of their balances in ringgit. */
    const byRisk = (parts: object = {}): object => ({
      kind: "groups",
      match: { filter: null, search: "" },
      levels: [{ field: "risk", sort: [{ by: "rowCount", direction: "desc" }] }],
      measures: [{ id: "balanceMyr", field: "balanceMyr", aggregations: ["sum"], scale: 2, rounding: "half-even" }],
      rowSorting: [],
      grandTotal: true,
      expansion: { default: "collapsed", except: [] },
      pageSizes: [10, 5],
      cursors: [],
      groupPageSizes: [],
      ...parts,
    });

    it("groups a dataset in the API, with the count and the money sum of each group, as its facets count them", async () => {
      const result = parseOutput(showcaseDatasets.analytics, (await call("invoice-manager/analytics", "QUERY", byRisk())).json);
      const facets = parseOutput(
        showcaseDatasets.facets,
        (await call("invoice-manager/facets", "QUERY", { match: { filter: null, search: "" }, fields: ["risk"] })).json,
      );
      const groups = result.kind === "groups" && result.children.kind === "groups" ? result.children.groups : [];

      expect(result).toMatchObject({ kind: "groups", rowCount: 120, idField: "id" });
      expect(groups.map(({ key, rowCount }) => [key, rowCount])).toEqual(
        facets.facets.at(0)?.values.map(({ value, count }) => [{ kind: "value", value }, count]),
      );
      expect(result.kind === "groups" ? result.total?.aggregates.at(0)?.value : null).toMatchObject({
        kind: "money",
        currency: "MYR",
      });
    });

    it("cuts a numbered page of the top-level groups for a pager, counting them all", async () => {
      /** The top-level keys, how many groups there are and the top level's cursor of the answer to `parts`. */
      const topOf = async (parts: object): Promise<{ keys: string[]; count: number; cursor: string | null }> => {
        const result = parseOutput(
          showcaseDatasets.analytics,
          (await call("invoice-manager/analytics", "QUERY", byRisk(parts))).json,
        );
        if (result.kind !== "groups" || result.children.kind !== "groups") throw new Error("Not a grouped answer");
        return {
          keys: result.children.groups.map(({ key }): string => JSON.stringify(key)),
          count: result.childCount,
          cursor: result.children.nextCursor,
        };
      };
      const first = await topOf({ pageSizes: [2, 5], topPage: { pageIndex: 0 } });
      const second = await topOf({ pageSizes: [2, 5], topPage: { pageIndex: 1 } });
      const all = await topOf({});

      expect(first.keys).toHaveLength(2);
      expect([...first.keys, ...second.keys]).toEqual(all.keys);
      expect([first.count, first.cursor]).toEqual([all.count, null]);
      const refused = await call("invoice-manager/analytics", "QUERY", byRisk({ topPage: { pageIndex: 10_001 } }));
      expect(refused.status).toBe(400);
    });

    it("pivots a dataset by two of its fields, with the grand total", async () => {
      const result = parseOutput(
        showcaseDatasets.analytics,
        (
          await call("invoice-manager/analytics", "QUERY", {
            kind: "pivot",
            match: { filter: null, search: "" },
            groupBy: [{ field: "risk", sort: { by: "key", direction: "asc", nulls: "last" } }],
            pivotBy: [{ field: "currency" }],
            measures: [{ id: "amount", field: "amount", aggregations: [{ aggregator: "count" }] }],
            totals: { subtotals: false, grand: true },
            maxGroups: 100,
          })
        ).json,
      );

      expect(result.kind === "pivot" ? result.total?.rowCount : null).toBe(120);
      expect(result.kind === "pivot" ? result.groups.reduce((sum, { rowCount }) => sum + rowCount, 0) : null).toBe(120);
    });

    it("leaves out the groups a group filter fails, counts them, and gives each group's share of the total", async () => {
      const measures = [
        {
          id: "balanceMyr",
          field: "balanceMyr",
          aggregations: ["sum", "count", "percentOfTotal"],
          scale: 4,
          rounding: "half-even",
        },
      ];
      /** The answer to a grouped view with these parts, and its top groups. */
      const read = async (
        parts: object,
      ): Promise<{ result: GridAnalyticsResult<ShowcaseRow>; groups: readonly GridAnalyticsGroupRow<ShowcaseRow>[] }> => {
        const result = parseOutput(
          showcaseDatasets.analytics,
          (await call("invoice-manager/analytics", "QUERY", byRisk(parts))).json,
        );
        return { result, groups: result.kind === "groups" && result.children.kind === "groups" ? result.children.groups : [] };
      };
      const all = await read({ measures });
      const largest = Math.max(...all.groups.map(({ rowCount }) => rowCount));
      const having = [{ depth: 0, measure: "balanceMyr", aggregator: "count", operator: "gte", value: String(largest) }];
      const filtered = await read({ measures, having });
      const shownRows = filtered.groups.reduce((sum, { rowCount }) => sum + rowCount, 0);

      expect(filtered.groups.length).toBeGreaterThan(0);
      expect(filtered.groups.length).toBeLessThan(all.groups.length);
      expect(filtered.result).toMatchObject({
        rowCount: 120,
        childCount: filtered.groups.length,
        hidden: { groups: all.groups.length - filtered.groups.length, rows: 120 - shownRows },
      });
      expect(all.result.kind === "groups" ? all.result.total?.aggregates.at(2)?.value : null).toEqual({
        kind: "decimal",
        value: "1",
      });
      expect(all.groups.every(({ aggregates }) => aggregates.at(2)?.value.kind === "decimal")).toBe(true);
    });

    it("refuses a group filter whose value is not decimal text, or names an aggregate it does not ask for", async () => {
      const filter = { depth: 0, measure: "balanceMyr", aggregator: "sum", operator: "gt", value: "10" };
      const object = await call(
        "invoice-manager/analytics",
        "QUERY",
        byRisk({ having: [{ ...filter, value: { minor: "10" } }] }),
      );
      const count = await call("invoice-manager/analytics", "QUERY", byRisk({ having: [{ ...filter, aggregator: "count" }] }));

      expect(object.status).toBe(400);
      expect(count.status).toBe(400);
    });

    it("refuses a field the dataset cannot be grouped by, and an unknown dataset", async () => {
      const customer = await call("invoice-manager/analytics", "QUERY", byRisk({ levels: [{ field: "customer", sort: [] }] }));
      const missing = await call("no-such-dataset/analytics", "QUERY", byRisk());

      expect(customer.status).toBe(400);
      expect(errorOf(customer).fieldErrors).toEqual({ "body.levels.0.field": ["No column customer can be grouped by"] });
      expect(missing.status).toBe(404);
    });
  });

  describe("QUERY /showcase-datasets/:id/export", () => {
    it("writes every matching row as a CSV file, with the headings asked for", async () => {
      const response = await fetch(`${server.origin}/showcase-datasets/invoice-manager/export`, {
        method: "QUERY",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          sorting: [{ field: "id", direction: "asc", nulls: "last" }],
          filter: null,
          search: "",
          columns: [
            { field: "id", header: "Invoice" },
            { field: "risk", header: "Risk" },
          ],
          timeZone: "Asia/Kuala_Lumpur",
        }),
      });
      const lines = (await response.text()).trim().split(/\r?\n/u);

      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toContain("text/csv");
      expect(lines.at(0)).toBe("Invoice,Risk");
      expect(lines).toHaveLength(121);
    });

    /** The export of the 60 invoices of scenario 27, by balance, in a format. */
    const exportOf = (format: string): Promise<Response> =>
      fetch(`${server.origin}/showcase-datasets/invoice-manager-60/export`, {
        method: "QUERY",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          sorting: [{ field: "balanceMyr", direction: "desc", nulls: "last" }],
          filter: null,
          search: "",
          columns: [
            { field: "id", header: "Invoice" },
            { field: "balanceMyr", header: "Balance in ringgit" },
            { field: "dueAt", header: "Due" },
          ],
          timeZone: "Asia/Kuala_Lumpur",
          format,
          title: "Invoices",
        }),
      });

    it("writes every matching row as an Excel workbook that reads back: 60 invoices, numbers and dates kept", async () => {
      const response = await exportOf("xlsx");
      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.load(await response.arrayBuffer());
      const sheet = workbook.worksheets.at(0);

      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toBe("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
      expect(response.headers.get("content-disposition")).toBe('attachment; filename="Invoices.xlsx"');
      expect(sheet?.name).toBe("Invoices");
      expect(sheet?.getRow(1).values).toEqual([undefined, "Invoice", "Balance in ringgit", "Due"]);
      expect(sheet?.rowCount).toBe(61);
      const balances = Array.from({ length: 60 }, (_: undefined, index: number) => sheet?.getRow(index + 2).getCell(2).value);
      expect(balances.every((balance) => z.number().safeParse(balance).success)).toBe(true);
      expect(balances).toEqual(balances.toSorted((a, b) => Number(b) - Number(a)));
      expect(sheet?.getRow(2).getCell(3).value).toBeInstanceOf(Date);
    });

    it("writes every matching row as a PDF of pages, the headings first", async () => {
      const response = await exportOf("pdf");
      const text = new TextDecoder("latin1").decode(await response.arrayBuffer());

      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toBe("application/pdf");
      expect(text.startsWith("%PDF-")).toBe(true);
      expect(text).toContain("(Invoice)");
      expect(text.match(/\/Type \/Page\b/gu)?.length).toBeGreaterThan(1);
    });

    it("refuses a format it cannot write", async () => {
      const response = await exportOf("json");

      expect(response.status).toBe(400);
    });

    it("refuses a column the dataset does not list before writing anything", async () => {
      const reply = await call("invoice-manager/export", "QUERY", {
        sorting: [],
        filter: null,
        search: "",
        columns: [{ field: "secret", header: "Secret" }],
        timeZone: "UTC",
      });

      expect(reply.status).toBe(400);
      expect(errorOf(reply).code).toBe("VALIDATION_FAILED");
    });
  });

  describe("GET /showcase-datasets/:id", () => {
    it("describes a dataset: its allow-list, its row count and its presentation data", async () => {
      const meta = parseOutput(showcaseDatasets.meta, (await call("invoice-manager-60", "GET")).json);

      expect(meta).toMatchObject({ id: "invoice-manager-60", rowId: "id", total: 60, scenario: { id: "invoice-manager" } });
      expect(meta.fields.map(({ name }) => name)).toContain("balanceMyr");
      expect(meta.columns.length).toBeGreaterThan(0);
    });

    it("gives a spreadsheet scenario its workbook", async () => {
      const meta = parseOutput(showcaseDatasets.meta, (await call("family-budget", "GET")).json);

      expect(meta.scenario.entry).toBe("Spreadsheet");
      expect(meta.workbook).not.toBeNull();
    });

    it("answers a dataset that does not exist with NOT_FOUND", async () => {
      expect((await call("no-such-dataset", "GET")).status).toBe(404);
    });
  });

  describe("PATCH /showcase-datasets/:id/rows/:rowId", () => {
    /** The row of risk-register with this id, read through the grid. */
    const rowOf = async (id: string): Promise<Record<string, z.core.util.JSONType> | undefined> => {
      const filter = {
        kind: "group",
        combinator: "and",
        children: [{ kind: "condition", field: "id", operator: "eq", value: id }],
      };
      return parseOutput(showcaseDatasets.page, (await call("risk-register", "QUERY", { ...gridQuery(), filter })).json).rows.at(
        0,
      );
    };

    it("changes an editable field, moves the version on, and the grid reads the change", async () => {
      const reply = await call("risk-register/rows/RSK-002", "PATCH", {
        changes: { status: "closed", likelihood: 1 },
        version: 1,
      });

      expect(reply.status).toBe(200);
      expect(parseOutput(showcaseDatasets.changeRow, reply.json)).toEqual({ rowId: "RSK-002", version: 2 });
      expect(await rowOf("RSK-002")).toMatchObject({ status: "closed", likelihood: 1 });

      const stale = await call("risk-register/rows/RSK-002", "PATCH", { changes: { status: "open" }, version: 1 });
      expect(stale.status).toBe(409);
      expect(errorOf(stale).code).toBe("CONFLICT");
      expect((await rowOf("RSK-002"))?.["status"]).toBe("closed");
    });

    it("rejects a field that cannot be changed or a value outside its choices, naming each, and a row that does not exist", async () => {
      const missing = await call("risk-register/rows/RSK-999", "PATCH", { changes: { status: "closed" }, version: null });
      const refused = await call("risk-register/rows/RSK-003", "PATCH", { changes: { id: "X", status: "lost" }, version: null });

      expect(missing.status).toBe(404);
      expect(errorOf(missing).refusal).toEqual({ code: "row-gone" });
      expect(refused.status).toBe(400);
      expect(errorOf(refused).fieldErrors).toEqual({
        "body.changes.id": ["This field cannot be changed"],
        "body.changes.status": ["This field takes one of its choices"],
      });
    });

    it("scores a scorecard's nodes above a KPI whose score changes, and its overall score with them", async () => {
      /** The overall score: the perspectives' scores weighted by their weights, worked out by the API. */
      const overall = async (): Promise<object | null | undefined> => {
        const answer = parseOutput(
          showcaseDatasets.analytics,
          (
            await call("strategy-scorecard/analytics", "QUERY", {
              kind: "groups",
              match: {
                filter: {
                  kind: "group",
                  combinator: "and",
                  children: [{ kind: "condition", field: "kind", operator: "eq", value: "perspective" }],
                },
                search: "",
              },
              levels: [],
              measures: [
                {
                  id: "score",
                  field: "score",
                  aggregations: ["weightedAverage"],
                  scale: 1,
                  rounding: "half-even",
                  weightField: "weight",
                },
              ],
              rowSorting: [],
              grandTotal: true,
              expansion: { default: "collapsed", except: [] },
              pageSizes: [1],
              groupPageSizes: [],
              cursors: [],
            })
          ).json,
        );
        return answer.kind === "groups" ? answer.total?.aggregates.at(0)?.value : null;
      };
      const level = async (parentId: string | null): Promise<readonly Record<string, z.core.util.JSONType>[]> =>
        parseOutput(
          showcaseDatasets.page,
          (
            await call("strategy-scorecard", "QUERY", {
              ...gridQuery({ pagination: { kind: "offset", pageIndex: 0, pageSize: 50 } }),
              parentId,
            })
          ).json,
        ).rows;
      expect(await overall()).toEqual({ kind: "decimal", value: "61.5" });

      const changed = await call("strategy-scorecard/rows/P1.O1.K1", "PATCH", { changes: { score: 98 }, version: null });
      expect(changed.status).toBe(200);
      const objective = (await level("P1")).find((row) => row["id"] === "P1.O1");
      const perspective = (await level(null)).find((row) => row["id"] === "P1");
      expect(objective).toMatchObject({ score: 75.6, status: "on-track" });
      expect(perspective?.["score"]).toBeGreaterThan(71.7);
      expect(await overall()).not.toEqual({ kind: "decimal", value: "61.5" });

      const refused = await call("strategy-scorecard/rows/P1", "PATCH", { changes: { score: 99 }, version: null });
      expect(refused.status).toBe(400);
      expect(errorOf(refused).fieldErrors).toEqual({
        "body.changes.score": ["This score is worked out from the scores under it: change a KPI's score instead"],
      });
      await call("strategy-scorecard/rows/P1.O1.K1", "PATCH", { changes: { score: 58 }, version: null });
      expect(await overall()).toEqual({ kind: "decimal", value: "61.5" });
    });

    it("refuses a change the contract does not allow", async () => {
      const reply = await call("risk-register/rows/x", "PATCH", { changes: {}, version: null });

      expect(reply.status).toBe(400);
      expect(errorOf(reply).code).toBe("VALIDATION_FAILED");
    });
  });

  describe("adding, removing and changing all matching rows of risk-register", () => {
    /** The risk-register rows a filter of one condition matches, read through the grid. */
    const rowsWhere = async (field: string, value: string): Promise<readonly Record<string, z.core.util.JSONType>[]> => {
      const filter = { kind: "group", combinator: "and", children: [{ kind: "condition", field, operator: "eq", value }] };
      const page = { kind: "offset", pageIndex: 0, pageSize: 100 };
      return parseOutput(
        showcaseDatasets.page,
        (await call("risk-register", "QUERY", { ...gridQuery(), filter, pagination: page })).json,
      ).rows;
    };

    const RISK = {
      title: "Supplier insolvency",
      category: "People",
      owner: "Aina",
      likelihood: 2,
      impact: 3,
      score: 6,
      band: "medium",
      residualScore: 3,
      status: "open",
      reviewDue: "2027-02-01",
    };

    it("adds a row with the next id, removes it at the version seen, and the grid reads both", async () => {
      const added = await call("risk-register/rows", "POST", { values: RISK });
      expect(added.status).toBe(201);
      const { rowId, version } = parseOutput(showcaseDatasets.addRow, added.json);
      expect({ rowId, version }).toEqual({ rowId: "RSK-061", version: 1 });
      expect(await rowsWhere("id", rowId)).toEqual([{ id: rowId, ...RISK }]);

      await call(`risk-register/rows/${rowId}`, "PATCH", { changes: { status: "closed" }, version: 1 });
      const stale = await call(`risk-register/rows/${rowId}?version=1`, "DELETE");
      expect(stale.status).toBe(409);
      const removed = await call(`risk-register/rows/${rowId}?version=2`, "DELETE");
      expect(removed.status).toBe(200);
      expect(parseOutput(showcaseDatasets.removeRow, removed.json)).toEqual({ rowId });
      expect(await rowsWhere("id", rowId)).toEqual([]);
      expect((await call(`risk-register/rows/${rowId}`, "DELETE")).status).toBe(404);
    });

    it("refuses a row that gives its id, or leaves out a field that cannot be empty, naming each", async () => {
      const { title: _title, ...untitled } = RISK;
      const refused = await call("risk-register/rows", "POST", { values: { ...untitled, id: "RSK-500" } });

      expect(refused.status).toBe(400);
      expect(errorOf(refused).fieldErrors).toEqual({
        "body.values.id": ["The API makes a new row's id"],
        "body.values.title": ["This field cannot be empty"],
      });
    });

    it("changes every row a filter matches, answering how many, and refuses a field that cannot be changed", async () => {
      const open = await rowsWhere("status", "open");
      const reply = await call("risk-register/rows", "PATCH", {
        match: {
          filter: {
            kind: "group",
            combinator: "and",
            children: [{ kind: "condition", field: "status", operator: "eq", value: "open" }],
          },
          search: "",
        },
        changes: { status: "accepted" },
      });

      expect(reply.status).toBe(200);
      expect(parseOutput(showcaseDatasets.changeMatching, reply.json)).toEqual({ changed: open.length });
      expect(open.length).toBeGreaterThan(0);
      expect(await rowsWhere("status", "open")).toEqual([]);

      const refused = await call("risk-register/rows", "PATCH", { match: { filter: null, search: "" }, changes: { title: "X" } });
      expect(refused.status).toBe(400);
      expect(errorOf(refused).fieldErrors).toEqual({ "body.changes.title": ["This field cannot be changed"] });
      expect(errorOf(refused).refusal).toBeUndefined();
    });

    it("changes nothing, as a conflict, when the rows the person confirmed are another number now", async () => {
      const every = { filter: null, search: "" };
      const all = (await rowsWhere("status", "mitigating")).length;
      const stale = await call("risk-register/rows", "PATCH", {
        match: every,
        changes: { status: "mitigating" },
        confirmed: { match: every, count: 1 },
      });

      expect(stale.status).toBe(409);
      expect(errorOf(stale)).toMatchObject({
        code: "CONFLICT",
        message: expect.stringMatching(/^1 rows were confirmed, but \d+ match now/u),
      });
      expect(await rowsWhere("status", "mitigating")).toHaveLength(all);
    });

    it("refuses a change whose filter reads a column it cannot filter by, naming the column and what to do", async () => {
      const unreadable = await call("risk-register/rows", "PATCH", {
        match: {
          filter: {
            kind: "group",
            combinator: "and",
            children: [{ kind: "condition", field: "secret", operator: "eq", value: "x" }],
          },
          search: "",
        },
        changes: { status: "accepted" },
      });

      expect(unreadable.status).toBe(400);
      expect(errorOf(unreadable)).toMatchObject({
        code: "VALIDATION_FAILED",
        message: "The rows could not be found: the filter on secret cannot be read here. Clear that filter and try again",
        refusal: { code: "unreadable-match", field: "secret" },
      });
    });
  });

  describe("POST /showcase-datasets/:id/rows/:rowId/copy and /restore", () => {
    it("copies a campaign with every stored field under a new id, and puts a removed one back where it stood", async () => {
      const page = async (): Promise<readonly Record<string, z.core.util.JSONType>[]> =>
        parseOutput(
          showcaseDatasets.page,
          (
            await call(
              "ad-campaign-performance",
              "QUERY",
              gridQuery({ pagination: { kind: "offset", pageIndex: 0, pageSize: 100 } }),
            )
          ).json,
        ).rows;
      const [first] = await page();
      const copied = await call(`ad-campaign-performance/rows/${String(first?.["id"])}/copy`, "POST", {
        changes: { name: "Copy", status: "draft" },
      });
      const { rowId } = parseOutput(showcaseDatasets.copyRow, copied.json);
      const copy = (await page()).find((row) => row["id"] === rowId);

      expect(copied.status).toBe(201);
      expect(copy).toEqual({ ...first, id: rowId, name: "Copy", status: "draft" });

      await call(`ad-campaign-performance/rows/${rowId}`, "DELETE");
      const restored = await call(`ad-campaign-performance/rows/${rowId}/restore`, "POST");

      expect(parseOutput(showcaseDatasets.restoreRow, restored.json)).toEqual({ rowId, version: 2 });
      expect((await page()).find((row) => row["id"] === rowId)).toEqual(copy);
      expect((await call(`ad-campaign-performance/rows/${rowId}/restore`, "POST")).status).toBe(404);
      await call(`ad-campaign-performance/rows/${rowId}`, "DELETE");
    });
  });

  describe("placing an added row or a copy", () => {
    it("copies a section right after its original, adds one first, and refuses a place that names no row", async () => {
      const ids = async (): Promise<readonly string[]> =>
        parseOutput(showcaseDatasets.page, (await call("document-sections-3", "QUERY", gridQuery())).json).rows.map((row) =>
          String(row["id"]),
        );
      const copied = await call("document-sections-3/rows/s-1/copy", "POST", { changes: { header: "Copy" }, afterRowId: "s-1" });
      const { rowId: copy } = parseOutput(showcaseDatasets.copyRow, copied.json);
      const added = await call("document-sections-3/rows", "POST", {
        values: { header: "Top", type: "Narrative", status: "In Process", target: 0, limit: 0, reviewer: "" },
        afterRowId: null,
      });
      const { rowId: top } = parseOutput(showcaseDatasets.addRow, added.json);

      expect(await ids()).toEqual([top, "s-1", copy, "s-2", "s-3"]);
      const nowhere = await call("document-sections-3/rows/s-1/copy", "POST", { changes: { header: "X" }, afterRowId: "s-99" });
      expect(nowhere.status).toBe(400);
      expect(errorOf(nowhere).fieldErrors).toEqual({ "body.afterRowId": ["No row has this id"] });
      await call(`document-sections-3/rows/${copy}`, "DELETE");
      await call(`document-sections-3/rows/${top}`, "DELETE");
    });
  });

  describe("POST /showcase-datasets/:id/rows/:rowId/move", () => {
    it("moves a section in the manual order, numbers every place again, and refuses a place it cannot take", async () => {
      const order = async (): Promise<readonly string[]> =>
        parseOutput(
          showcaseDatasets.page,
          (await call("section-order", "QUERY", gridQuery({ sorting: [{ field: "order", direction: "asc", nulls: "last" }] })))
            .json,
        ).rows.map((row) => `${String(row["id"])}:${String(row["order"])}`);

      const moved = await call("section-order/rows/s-3/move", "POST", { beforeRowId: "s-1", version: 1 });

      expect(moved.status).toBe(201);
      expect(parseOutput(showcaseDatasets.moveRow, moved.json)).toEqual({ rowId: "s-3", version: 2 });
      expect(await order()).toEqual(["s-3:1", "s-1:2", "s-2:3", "s-4:4", "s-5:5", "s-6:6"]);

      const stale = await call("section-order/rows/s-3/move", "POST", { beforeRowId: null, version: 1 });
      expect(stale.status).toBe(409);
      const nowhere = await call("section-order/rows/s-3/move", "POST", { beforeRowId: "s-99", version: null });
      expect(nowhere.status).toBe(400);
      expect(errorOf(nowhere).fieldErrors).toEqual({ "body.beforeRowId": ["No row has this id"] });
      expect((await call("section-copies/rows/s-3/move", "POST", { beforeRowId: null, version: null })).status).toBe(400);

      await call("section-order/rows/s-3/move", "POST", { beforeRowId: "s-4", version: null });
      expect(await order()).toEqual(["s-1:1", "s-2:2", "s-3:3", "s-4:4", "s-5:5", "s-6:6"]);
    });
  });

  describe("POST /showcase-datasets/:id/visits/book and /release", () => {
    /** A site of the visit plan, as the API serves it now. */
    const site = async (id: string): Promise<Record<string, z.core.util.JSONType>> => {
      const page = parseOutput(
        showcaseDatasets.page,
        (
          await call("service-visit-planner", "QUERY", {
            ...gridQuery(),
            filter: {
              kind: "group",
              combinator: "and",
              children: [{ kind: "condition", field: "id", operator: "eq", value: id }],
            },
          })
        ).json,
      );
      return page.rows.at(0) ?? {};
    };

    it("books a site's visits to book and works its coverage and counts out again; the release puts them back", async () => {
      const before = await site("SITE-001");
      const booked = await call("service-visit-planner/visits/book", "POST", { target: { kind: "rows", rowIds: ["SITE-001"] } });

      expect(booked.status).toBe(201);
      expect(parseOutput(showcaseDatasets.bookVisits, booked.json)).toEqual({
        visits: [{ rowId: "SITE-001", day: "2026-12-29" }],
      });
      expect(before).toMatchObject({ "visit-2026-12-29": "unbooked", coverage: 75, unbooked: 1 });
      expect(await site("SITE-001")).toMatchObject({ "visit-2026-12-29": "booked", coverage: 100, unbooked: 0 });

      const released = await call("service-visit-planner/visits/release", "POST", {
        visits: [{ rowId: "SITE-001", day: "2026-12-29" }],
      });

      expect(parseOutput(showcaseDatasets.releaseVisits, released.json)).toEqual({ released: 1 });
      expect(await site("SITE-001")).toEqual(before);
    });

    it("books every matching site only at the count confirmed, and refuses a dataset with no visit plan", async () => {
      const match = { filter: null, search: "Kuantan" };
      const matching = parseOutput(
        showcaseDatasets.page,
        (await call("service-visit-planner", "QUERY", gridQuery({ search: "Kuantan" }))).json,
      );
      const total = z.number().parse(matching.total);
      const stale = await call("service-visit-planner/visits/book", "POST", {
        target: { kind: "all-matching", match, excludedRowIds: [], count: total + 1 },
      });

      expect(stale.status).toBe(409);
      expect(errorOf(stale).code).toBe("CONFLICT");

      const booked = await call("service-visit-planner/visits/book", "POST", {
        target: { kind: "all-matching", match, excludedRowIds: [], count: total },
      });
      const { visits } = parseOutput(showcaseDatasets.bookVisits, booked.json);

      expect(new Set(visits.map((visit) => visit.rowId))).toEqual(
        new Set(matching.rows.filter((row) => Number(row["unbooked"]) > 0).map((row) => row["id"])),
      );
      expect(
        parseOutput(
          showcaseDatasets.releaseVisits,
          (await call("service-visit-planner/visits/release", "POST", { visits })).json,
        ),
      ).toEqual({
        released: visits.length,
      });

      const refused = await call("risk-register/visits/book", "POST", { target: { kind: "rows", rowIds: ["RSK-001"] } });
      expect(refused.status).toBe(400);
      expect(errorOf(refused).code).toBe("VALIDATION_FAILED");
    });
  });

  describe("recounting a stock line (scenario 29)", () => {
    it("works the line's figures out from the count it is sent, and refuses a figure sent by hand", async () => {
      const filter = {
        kind: "group",
        combinator: "and",
        children: [{ kind: "condition", field: "id", operator: "eq", value: "ITM-000001" }],
      };
      const lineOf = async (): Promise<Record<string, z.core.util.JSONType> | undefined> =>
        parseOutput(showcaseDatasets.page, (await call("inventory-manager", "QUERY", { ...gridQuery(), filter })).json).rows.at(
          0,
        );
      const before = await lineOf();
      const recount = await call("inventory-manager/rows/ITM-000001", "PATCH", { changes: { monthEndCount: 0 }, version: null });
      const byHand = await call("inventory-manager/rows/ITM-000001", "PATCH", { changes: { status: "in stock" }, version: null });

      expect(recount.status).toBe(200);
      expect(await lineOf()).toMatchObject({
        monthEndCount: 0,
        countVariance: -Number(before?.["closing"]),
        stockValue: 0,
        needsReorder: true,
        poValue: Number(before?.["reorderQuantity"]) * Number(before?.["unitCost"]),
        status: "out of stock",
      });
      expect(byHand.status).toBe(400);
      expect(errorOf(byHand).fieldErrors).toEqual({ "body.changes.status": ["This field cannot be changed"] });
    });
  });

  describe("saving a sheet's cells as row changes", () => {
    it("keeps a product line's, an allocation's, a rota day's and a section's edited cells", async () => {
      const saves = [
        await call("product-lines/rows/PRD-0001", "PATCH", {
          changes: { stock: 12, price: null, status: "Draft" },
          version: null,
        }),
        await call("stock-allocations/rows/a-1", "PATCH", { changes: { allocated: 90 }, version: null }),
        await call("staff-rota/rows/s-1", "PATCH", { changes: { Mon: "N", Sun: "OFF" }, version: null }),
        await call("document-sections-8/rows/s-1", "PATCH", { changes: { target: 20, limit: 6 }, version: null }),
      ];

      expect(saves.map((save) => save.status)).toEqual([200, 200, 200, 200]);
      const rota = parseOutput(showcaseDatasets.page, (await call("staff-rota", "QUERY", gridQuery())).json);
      expect(rota.rows.at(0)).toMatchObject({ id: "s-1", Mon: "N", Sun: "OFF" });
    });

    it("refuses a stock below 0, an allocation past the shelf and a shift that is not one, each on its field", async () => {
      const stock = await call("product-lines/rows/PRD-0002", "PATCH", { changes: { stock: -1 }, version: null });
      const shelf = await call("stock-allocations/rows/a-1", "PATCH", { changes: { allocated: 500 }, version: null });
      const shift = await call("staff-rota/rows/s-2", "PATCH", { changes: { Tue: "X" }, version: null });

      expect([stock.status, shelf.status, shift.status]).toEqual([400, 400, 400]);
      expect(errorOf(stock).fieldErrors).toEqual({ "body.changes.stock": ["Stock is a whole number of at least 0"] });
      expect(errorOf(shelf).fieldErrors["body.changes.allocated"]).toEqual([
        expect.stringMatching(/^At most \d+ can be allocated here$/u),
      ]);
      expect(errorOf(shift).fieldErrors).toEqual({ "body.changes.Tue": ["This field takes one of its choices"] });
    });
  });

  describe("POST /showcase-datasets/:id/jobs/advance and /jobs/:rowId/retry", () => {
    /** The jobs of the queue, as the API serves them now, by id. */
    const jobs = async (): Promise<ReadonlyMap<string, Record<string, z.core.util.JSONType>>> => {
      const page = parseOutput(showcaseDatasets.page, (await call("background-jobs", "QUERY", gridQuery())).json);
      return new Map(page.rows.map((row) => [String(row["id"]), row]));
    };

    it("moves the running jobs on each tick and retries a failed job; a job that has not failed is refused", async () => {
      const ticked = await call("background-jobs/jobs/advance", "POST");

      expect(ticked.status).toBe(201);
      expect(parseOutput(showcaseDatasets.advanceJobs, ticked.json)).toEqual({
        jobs: [
          { rowId: "j-1", version: 2 },
          { rowId: "j-2", version: 2 },
        ],
      });
      expect((await jobs()).get("j-1")).toMatchObject({ state: "running", progress: 40 });

      const retried = await call("background-jobs/jobs/j-4/retry", "POST");

      expect(parseOutput(showcaseDatasets.retryJob, retried.json)).toEqual({ rowId: "j-4", version: 2 });
      expect((await jobs()).get("j-4")).toMatchObject({
        state: "queued",
        progress: 0,
        log: ["Queued", "Started on worker-3", "Out of memory at 52%", "Retried"],
      });

      const refused = await call("background-jobs/jobs/j-5/retry", "POST");
      expect(refused.status).toBe(400);
      expect(errorOf(refused).message).toBe("Only a failed job can be retried");
      const notAQueue = await call("risk-register/jobs/advance", "POST");
      expect(notAQueue.status).toBe(400);
      expect(errorOf(notAQueue).message).toBe("This dataset holds no job queue");
    });
  });

  describe("QUERY /showcase-datasets/:id/import/preview", () => {
    it("reads pasted lines, checks each as an added row, pages them, and stores nothing; a bad email is refused on add too", async () => {
      const text = "Name,Email,Plan\nHana Lee,hana@example.com,team\nNo Plan,np@example.com,\nBad,not-an-email,starter";
      const answer = await call("import-customers/import/preview", "QUERY", {
        text,
        mapping: null,
        query: gridQuery({ pagination: { kind: "offset", pageIndex: 0, pageSize: 2 } }),
      });

      expect(answer.status).toBe(200);
      const preview = parseOutput(showcaseDatasets.importPreview, answer.json);
      expect(preview).toMatchObject({
        headings: ["Name", "Email", "Plan"],
        mapping: ["name", "email", "plan"],
        lineCount: 3,
        ready: [{ name: "Hana Lee", email: "hana@example.com", plan: "team" }],
      });
      expect(preview.page.total).toBe(3);
      expect(preview.page.rows.map(({ line, problem }) => [line, problem])).toEqual([
        [2, null],
        [3, { field: "plan", message: "This field cannot be empty" }],
      ]);
      const stored = parseOutput(showcaseDatasets.page, (await call("import-customers", "QUERY", gridQuery())).json);
      expect(stored.total).toBe(2);

      const added = await call("import-customers/rows", "POST", {
        values: { name: "Bad", email: "not-an-email", plan: "starter" },
      });
      expect(added.status).toBe(400);
      expect(errorOf(added).fieldErrors).toEqual({ "body.values.email": ["This field takes an email address"] });
      const missing = await call("nothing-here/import/preview", "QUERY", { text, mapping: null, query: gridQuery() });
      expect(missing.status).toBe(404);
    });
  });

  describe("QUERY /showcase-datasets/:id/workbook/:sheetId and PATCH its cells (D22)", () => {
    it("reads a sheet's rows in its order, sets a cell, and describes the workbook as the save left it", async () => {
      const read = async (): Promise<readonly ShowcaseRow[]> =>
        parseOutput(
          showcaseDatasets.workbookSheet,
          (await call("fourplex-pro-forma/workbook/assumptions", "QUERY", gridQuery())).json,
        ).rows;
      expect((await read()).slice(0, 2)).toEqual([
        { id: "units", label: "Units", value: 4 },
        { id: "rent", label: "Monthly rent per unit", value: 2179 },
      ]);

      const saved = await call("fourplex-pro-forma/workbook/assumptions/cells", "PATCH", {
        changes: [{ rowId: "rent", columnId: "value", value: 2300 }],
      });
      expect(parseOutput(showcaseDatasets.changeCells, saved.json)).toEqual({ changed: 1 });
      expect((await read()).at(1)).toEqual({ id: "rent", label: "Monthly rent per unit", value: 2300 });
      const meta = parseOutput(showcaseDatasets.meta, (await call("fourplex-pro-forma", "GET")).json);
      expect(JSON.stringify(meta.workbook)).toContain(
        '{"cell":{"sheetId":"assumptions","rowId":"rent","columnId":"value"},"input":{"kind":"number","value":2300}}',
      );

      const sorted = await call(
        "fourplex-pro-forma/workbook/assumptions",
        "QUERY",
        gridQuery({ sorting: [{ field: "value", direction: "asc", nulls: "last" }] }),
      );
      expect(sorted.status).toBe(400);
      expect((await call("fourplex-pro-forma/workbook/gone", "QUERY", gridQuery())).status).toBe(404);
      expect((await call("risk-register/workbook/assumptions", "QUERY", gridQuery())).status).toBe(404);
      const offSheet = await call("fourplex-pro-forma/workbook/assumptions/cells", "PATCH", {
        changes: [{ rowId: "nowhere", columnId: "value", value: 1 }],
      });
      expect(offSheet.status).toBe(400);
      expect(errorOf(offSheet)).toMatchObject({
        message: 'The sheet has no cell in row "nowhere", column "value"',
        fieldErrors: {},
      });
    });
  });

  describe("a set of SLOs under a what-if (D4)", () => {
    /** The groups request that counts the SLOs in each state. */
    const byState = {
      kind: "groups",
      match: { filter: null, search: "" },
      levels: [{ field: "state", sort: [] }],
      measures: [],
      rowSorting: [],
      grandTotal: true,
      expansion: { default: "collapsed", except: [] },
      pageSizes: [10],
      groupPageSizes: [],
      cursors: [],
    };
    const SloSchema = z.looseObject({
      id: z.string(),
      objective: z.number(),
      window: z.string(),
      level: z.number(),
      budgetLeft: z.number(),
      state: z.string(),
    });
    /** The SLOs of a page read, least budget left first. */
    const slos = async (address: string): Promise<z.infer<typeof SloSchema>[]> => {
      const sorting: GridQuery["sorting"] = [{ field: "budgetLeft", direction: "asc", nulls: "last" }];
      const reply = await call(
        address,
        "QUERY",
        gridQuery({ sorting, pagination: { kind: "offset", pageIndex: 0, pageSize: 50 } }),
      );
      expect(reply.status).toBe(200);
      return parseOutput(showcaseDatasets.page, reply.json).rows.map((row) => SloSchema.parse(row));
    };

    it("measures every SLO again under the objective and window in the address, sorts and counts by the new state", async () => {
      const stored = await slos("slo-reliability-index");
      const whatIf = await slos("slo-reliability-index?objective=99&window=7d");

      expect(whatIf).toHaveLength(stored.length);
      expect(new Set(whatIf.map((slo) => `${slo.objective} ${slo.window}`))).toEqual(new Set(["99 7d"]));
      expect(whatIf.map((slo) => slo.budgetLeft)).toEqual(whatIf.map((slo) => slo.budgetLeft).toSorted((a, b) => a - b));
      for (const slo of whatIf) {
        expect(slo.state).toBe(slo.budgetLeft <= 0 ? "exhausted" : slo.budgetLeft < 25 ? "at-risk" : "healthy");
      }
      expect(whatIf.map((slo) => slo.level)).not.toEqual(stored.map((slo) => slo.level));

      const counted = parseOutput(
        showcaseDatasets.analytics,
        (await call("slo-reliability-index/analytics?objective=99&window=7d", "QUERY", byState)).json,
      );
      const counts = counted.kind === "groups" && counted.children.kind === "groups" ? counted.children.groups : [];
      expect(new Map(counts.map((group) => [group.key.kind === "value" ? group.key.value : "", group.rowCount]))).toEqual(
        new Map(
          [...new Set(whatIf.map((slo) => slo.state))].map((state) => [
            state,
            whatIf.filter((slo) => slo.state === state).length,
          ]),
        ),
      );
      expect(await slos("slo-reliability-index")).toEqual(stored);
    });

    it("refuses an objective out of bounds, and a what-if of a dataset that holds no SLOs", async () => {
      const high = await call("slo-reliability-index?objective=100", "QUERY", gridQuery());
      expect(high.status).toBe(400);
      expect(Object.keys(errorOf(high).fieldErrors ?? {})).toEqual(["query.objective"]);

      const other = await call("invoice-manager/analytics?window=7d", "QUERY", { ...byState, levels: [] });
      expect(other.status).toBe(400);
      expect(errorOf(other).code).toBe("VALIDATION_FAILED");
    });

    it("measures an SLO again when its window changes, and not when it is muted", async () => {
      const [first] = await slos("slo-reliability-index");
      const id = first?.id ?? "";
      const read = async (): Promise<z.infer<typeof SloSchema> | undefined> =>
        (await slos("slo-reliability-index")).find((slo) => slo.id === id);

      expect((await call(`slo-reliability-index/rows/${id}`, "PATCH", { changes: { muted: true }, version: null })).status).toBe(
        200,
      );
      expect(await read()).toMatchObject({ level: first?.level, budgetLeft: first?.budgetLeft, muted: true });

      const window = first?.window === "7d" ? "90d" : "7d";
      expect((await call(`slo-reliability-index/rows/${id}`, "PATCH", { changes: { window }, version: null })).status).toBe(200);
      const whatIf = (await slos(`slo-reliability-index?window=${window}`)).find((slo) => slo.id === id);
      expect(await read()).toEqual({ ...whatIf, muted: true });
    });
  });
});
