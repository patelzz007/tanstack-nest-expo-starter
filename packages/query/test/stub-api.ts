import type { IncomingMessage, ServerResponse } from "node:http";
import { text } from "node:stream/consumers";

import {
  contract,
  type GridAnalyticsResult,
  GridAnalyticsRequestSchema,
  type GridPage,
  gridContract,
  type Health,
  type JsonValue,
  type ShowcaseDatasetMeta,
  type ShowcaseRow,
  type Todo,
} from "@repo/contracts";

import { type Held, type ReceivedCall, success } from "./fake-api.ts";
import { FakeTodoApi } from "./fake-todo-api.ts";
import { Upstream } from "./proxy/upstream.ts";

const HEALTH: Health = { status: "ok", uptime: 125, timestamp: 1_767_323_045_000 };

/** A showcase dataset's path: `/showcase-datasets/team-members-487`, its metadata (GET) or a page (QUERY). */
const SHOWCASE_PAGE_PATH = /^\/showcase-datasets\/([a-z0-9-]+)$/u;
/** A sheet of a dataset's workbook, or its cells: `/showcase-datasets/budget/workbook/summary(/cells)`. */
const SHOWCASE_SHEET_PATH = /^\/showcase-datasets\/[a-z0-9-]+\/workbook\/[a-z0-9-]+(\/cells)?$/u;
/** A dataset's analytics or the counts of its values: `/showcase-datasets/budget/analytics`, `…/facets`. */
const SHOWCASE_READ_PATH = /^\/showcase-datasets\/[a-z0-9-]+\/(analytics|facets)$/u;
/** A preview of pasted lines: `/showcase-datasets/import-customers/import/preview`. */
const SHOWCASE_PREVIEW_PATH = /^\/showcase-datasets\/[a-z0-9-]+\/import\/preview$/u;
const NO_ROWS: GridPage<ShowcaseRow> = { rows: [], total: 0, nextCursor: null };

/** The analytics of no rows, as the request asks for them: no groups, or an empty pivot. */
function noAnalytics(body: JsonValue | undefined): GridAnalyticsResult<ShowcaseRow> {
  const request = GridAnalyticsRequestSchema.safeParse(body);
  if (request.success && request.data.kind === "pivot") {
    return { kind: "pivot", groups: [], total: null, truncated: null };
  }
  return {
    kind: "groups",
    rowCount: 0,
    childCount: 0,
    total: null,
    idField: "id",
    children: { kind: "groups", groups: [], nextCursor: null },
  };
}

/** A dataset with no fields of its own, as the stub describes any dataset it holds no metadata for. */
function blankMeta(id: string, total: number): ShowcaseDatasetMeta {
  return {
    id,
    scenario: { id, number: "0", title: id, catalogue: "example", entry: "DataTable", preset: "default" },
    rowId: "id",
    total,
    fields: [],
    columns: [],
    kpis: [],
    workbook: null,
  };
}

/**
 * The fake API of todos, two to a page, which also answers the health check and the showcase datasets' reads: each
 * dataset answers the page `showcasePages` holds for it, or no rows, and the metadata `showcaseMeta` gives; a
 * workbook sheet has no rows and a save changes no cell; an import preview reads no lines; the analytics find no groups
 * and the facets count no values.
 */
export class DemoApi extends FakeTodoApi {
  /** Set to hold the answer to the health check back until it is resolved. */
  public healthGate: Held<undefined> | undefined;
  /** The page each showcase dataset answers, by id. */
  public readonly showcasePages = new Map<string, GridPage<ShowcaseRow>>();
  /** The metadata a dataset answers, as the API stores it, or `null` for one with no fields that counts its page. */
  public showcaseMeta: (id: string) => ShowcaseDatasetMeta | null = (): null => null;

  public constructor(seed: readonly Todo[]) {
    super(seed);
    const answerTodos = this.handler;
    this.handler = async (call: ReceivedCall): Promise<Response> => {
      const { showcaseDatasets } = gridContract;
      const dataset = SHOWCASE_PAGE_PATH.exec(call.path)?.at(1);
      if (dataset !== undefined) {
        const page = this.showcasePages.get(dataset) ?? NO_ROWS;
        if (call.method === "GET")
          return success(showcaseDatasets.meta, this.showcaseMeta(dataset) ?? blankMeta(dataset, page.total ?? 0));
        return success(showcaseDatasets.page, page);
      }
      const sheet = SHOWCASE_SHEET_PATH.exec(call.path);
      if (sheet !== null) {
        return sheet.at(1) === undefined
          ? success(showcaseDatasets.workbookSheet, NO_ROWS)
          : success(showcaseDatasets.changeCells, { changed: 0 });
      }
      const read = SHOWCASE_READ_PATH.exec(call.path)?.at(1);
      if (read === "facets") return success(showcaseDatasets.facets, { facets: [] });
      if (read === "analytics") return success(showcaseDatasets.analytics, noAnalytics(call.body));
      if (SHOWCASE_PREVIEW_PATH.test(call.path)) {
        const preview = { headings: [], mapping: [], lineCount: 0, ready: [], page: { rows: [], total: 0, nextCursor: null } };
        return success(showcaseDatasets.importPreview, preview);
      }
      if (call.path !== contract.health.check.path) return answerTodos(call);

      await this.healthGate?.promise;
      return success(contract.health.check, HEALTH);
    };
  }
}

/** The `fetch` of a browser whose app forwards `/api` to this fake API. */
export function browserFetch(api: DemoApi): DemoApi["fetch"] {
  return (url, init) => api.fetch(url.replace(/^\/api\//, "https://api.test/"), init);
}

/** The fake API as a real HTTP server on a free port, for tests that run a built application. */
export class StubApi {
  public readonly api: DemoApi;
  private readonly server: Upstream;

  private constructor(server: Upstream, api: DemoApi) {
    this.server = server;
    this.api = api;
    server.takeOver = (response, request): Promise<void> => this.answer(response, request);
  }

  /** Starts a server with these todos. */
  public static async start(seed: readonly Todo[]): Promise<StubApi> {
    return new StubApi(await Upstream.start(), new DemoApi(seed));
  }

  /** Where the server listens, for `API_URL`. */
  public get url(): string {
    return this.server.url;
  }

  /** Stops the server. */
  public async stop(): Promise<void> {
    await this.server.stop();
  }

  /** Answers one request with what the fake API says. */
  private async answer(response: ServerResponse, request: IncomingMessage): Promise<void> {
    const body = await text(request);
    const answer = await this.api.fetch(new URL(String(request.url), "https://api.test").href, {
      method: String(request.method),
      headers: {},
      signal: new AbortController().signal,
      redirect: "error",
      ...(body === "" ? {} : { body }),
    });

    response.writeHead(answer.status, { "content-type": "application/json" });
    response.end(await answer.text());
  }
}
