import type { IncomingMessage, ServerResponse } from "node:http";
import { text } from "node:stream/consumers";

import { contract, type GridPage, gridContract, type Health, type ShowcaseRow, type Todo } from "@repo/contracts";

import { type Held, type ReceivedCall, success } from "./fake-api.ts";
import { FakeTodoApi } from "./fake-todo-api.ts";
import { Upstream } from "./proxy/upstream.ts";

const HEALTH: Health = { status: "ok", uptime: 125, timestamp: 1_767_323_045_000 };

/** A showcase dataset's page path: `/showcase-datasets/team-members-487`. */
const SHOWCASE_PAGE_PATH = /^\/showcase-datasets\/([a-z0-9-]+)$/u;

/**
 * The fake API of todos, two to a page, which also answers the health check and the showcase datasets' page queries:
 * each dataset answers the page `showcasePages` holds for it, or no rows.
 */
export class DemoApi extends FakeTodoApi {
  /** Set to hold the answer to the health check back until it is resolved. */
  public healthGate: Held<undefined> | undefined;
  /** The page each showcase dataset answers, by id. */
  public readonly showcasePages = new Map<string, GridPage<ShowcaseRow>>();

  public constructor(seed: readonly Todo[]) {
    super(seed);
    const answerTodos = this.handler;
    this.handler = async (call: ReceivedCall): Promise<Response> => {
      const dataset = SHOWCASE_PAGE_PATH.exec(call.path)?.at(1);
      if (dataset !== undefined) {
        const page = this.showcasePages.get(dataset) ?? { rows: [], total: 0, nextCursor: null };
        return success(gridContract.showcaseDatasets.page, page);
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
