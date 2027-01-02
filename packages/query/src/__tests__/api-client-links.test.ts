import { contract, gridContract } from "@repo/contracts";
import { emptyGridQuery } from "@repo/ui-kit-logic";
import { MutationObserver, type QueryKey } from "@tanstack/react-query";
import { describe, expect, it } from "vite-plus/test";

import { clientConfig, FakeApi, type Handler, success } from "../../test/fake-api.js";
import { page, todo, uuid } from "../../test/fixtures.js";
import { type ApiClient, createApiClient } from "../index.js";

const { todos } = contract;
const { todoGrid } = gridContract;
const params = { id: uuid(1) };

/** Answers the two changes these tests make. */
const answer: Handler = ({ path }) =>
  path.startsWith("/todos/grid/")
    ? success(todoGrid.update, { kind: "applied", affected: 1 })
    : success(todos.update, todo(1, { done: true }));

/** Which of the cached results are out of date. */
function outdated({ queryClient }: ApiClient): QueryKey[] {
  return queryClient
    .getQueryCache()
    .findAll({ stale: true })
    .map(({ queryKey }) => queryKey.slice(0, 2));
}

/** A browser client with a page of the todos list and of the todos grid in its cache. */
function filled(): ApiClient {
  const client = createApiClient(clientConfig(new FakeApi(answer)));
  client.queryClient.setQueryData(client.api.todos.list.queryKey(), page([todo(1)]));
  client.queryClient.setQueryData(client.api.todoGrid.page.queryKey({ body: emptyGridQuery(10) }), {
    rows: [todo(1)],
    total: 1,
    nextCursor: null,
  });
  return client;
}

describe("a browser client", () => {
  it("makes the todos grid out of date after a change to one todo, and the todos after a bulk change", async () => {
    const single = filled();
    expect(outdated(single)).toEqual([]);
    await new MutationObserver(single.queryClient, single.api.todos.update.mutationOptions()).mutate({
      params,
      body: { done: true },
    });
    expect(outdated(single)).toEqual([
      ["todos", "list"],
      ["todoGrid", "page"],
    ]);

    const bulk = filled();
    await new MutationObserver(bulk.queryClient, bulk.api.todoGrid.update.mutationOptions()).mutate({
      body: { selection: { kind: "explicit", ids: [uuid(1)] }, changes: { done: true } },
    });
    expect(outdated(bulk)).toEqual([
      ["todos", "list"],
      ["todoGrid", "page"],
    ]);
  });
});
