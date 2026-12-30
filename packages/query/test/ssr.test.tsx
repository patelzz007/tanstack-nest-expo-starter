import { contract } from "@repo/contracts";
import { dehydrate, hydrate, QueryClientProvider, QueryObserver, useInfiniteQuery, useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vite-plus/test";

import { type ApiClient, createApiClient } from "../src/api-client.js";
import { ApiProvider, useApi } from "../src/api-provider.js";
import { useSubscription } from "../src/use-subscription.js";
import { clientConfig, FakeApi, success } from "./fake-api.js";
import { page, todo, uuid } from "./fixtures.js";

const { todos } = contract;
const params = { id: uuid(1) };

/** Shows one todo and a list, and listens to changes. */
function Screen(): ReactNode {
  const api = useApi();
  const one = useQuery(api.todos.byId.queryOptions({ params }));
  const list = useInfiniteQuery(api.todos.list.infiniteQueryOptions());
  const { status } = useSubscription(api.todos.changes.subscriptionOptions());
  return <p>{[one.data?.title, list.data?.pages.length, status].join("|")}</p>;
}

/** Starts a client the way one request, or one browser tab, does. */
function start(): ApiClient & { server: FakeApi } {
  const server = new FakeApi(({ path }) =>
    path.startsWith("/todos?") ? success(todos.list, page([todo(1)])) : success(todos.byId, todo(1)),
  );
  return { server, ...createApiClient(clientConfig(server)) };
}

describe("server rendering", () => {
  it("puts prefetched data into the HTML, and the browser does not fetch it again", async () => {
    const onServer = start();
    await Promise.all([
      onServer.queryClient.ensureQueryData(onServer.api.todos.byId.queryOptions({ params })),
      onServer.queryClient.ensureInfiniteQueryData(onServer.api.todos.list.infiniteQueryOptions()),
    ]);

    const html = renderToString(
      <ApiProvider client={onServer}>
        <QueryClientProvider client={onServer.queryClient}>
          <Screen />
        </QueryClientProvider>
      </ApiProvider>,
    );
    expect(html).toBe("<p>Todo 1|1|connecting</p>");
    // The stream waits for the browser: effects do not run on a server.
    expect(onServer.server.log).toEqual([`GET /todos/${uuid(1)}`, "GET /todos?limit=20"]);

    const inBrowser = start();
    hydrate(inBrowser.queryClient, JSON.parse(JSON.stringify(dehydrate(onServer.queryClient))));
    const observer = new QueryObserver(inBrowser.queryClient, inBrowser.api.todos.byId.queryOptions({ params }));
    const stop = observer.subscribe(() => undefined);
    expect(observer.getCurrentResult()).toMatchObject({ data: todo(1), fetchStatus: "idle" });
    stop();
    expect(inBrowser.server.requests).toEqual([]);
  });

  it("keeps the data of one request away from the next", async () => {
    const [first, second] = [start(), start()];
    await first.queryClient.ensureQueryData(first.api.todos.byId.queryOptions({ params }));
    expect(second.queryClient.getQueryCache().getAll()).toEqual([]);
  });
});
