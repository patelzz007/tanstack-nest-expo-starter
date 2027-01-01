import type { GridQuery } from "@repo/contracts";
import { emptyGridQuery, encodeGridQueryParams } from "@repo/ui-kit-logic";
import { createMemoryHistory, createRootRoute, createRoute, createRouter, Outlet, RouterProvider } from "@tanstack/react-router";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import type { ReactElement } from "react";
import { afterEach, describe, expect, it } from "vite-plus/test";

import { createRouterGridUrlState, gridUrlParamsOf, useGridUrlState } from "../grid-url-state";

const NAMES = ["v", "q", "f", "page", "size"];

afterEach(cleanup);

/** Shows what the grid reads from the address, through the hook. */
function Probe(): ReactElement {
  const url = useGridUrlState(NAMES);
  return <output>{JSON.stringify([...url.read()])}</output>;
}

/** A router on a memory history at `path`, with one page that shows the probe. */
async function routerAt(path: string) {
  const rootRoute = createRootRoute({ component: Outlet });
  const page = createRoute({ getParentRoute: () => rootRoute, path: "/deals", component: Probe });
  const router = createRouter({
    routeTree: rootRoute.addChildren([page]),
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  await router.load();
  return router;
}

describe("createRouterGridUrlState", () => {
  it("reads only the grid's own parameters, as the text the grid wrote", async () => {
    const router = await routerAt("/deals?q=milk&page=2&tab=open&f=%5B%22%26%22%5D");
    const url = createRouterGridUrlState(router, NAMES);
    expect(url.read()).toEqual(
      new Map([
        ["q", "milk"],
        ["page", "2"],
        ["f", '["&"]'],
      ]),
    );
  });

  it("writes its parameters, keeping the others, the path and the hash, and removes those it no longer has", async () => {
    const router = await routerAt("/deals?q=milk&tab=open#top");
    const url = createRouterGridUrlState(router, NAMES);
    url.write(
      new Map([
        ["page", "3"],
        ["f", '["&",["done","eq",true]]'],
        ["other", "x"],
      ]),
      { replace: false },
    );
    await waitFor(() => expect(router.history.location.search).toContain("page=3"));
    expect(router.history.location.pathname).toBe("/deals");
    expect(router.history.location.hash).toBe("#top");
    expect(router.history.location.search).not.toContain("q=");
    expect(router.history.location.search).not.toContain("other");
    expect(router.history.location.search).toContain("tab=open");
    expect(url.read()).toEqual(
      new Map([
        ["page", "3"],
        ["f", '["&",["done","eq",true]]'],
      ]),
    );
  });

  it("reads back any text it wrote, also text that looks like JSON", async () => {
    const router = await routerAt("/deals");
    const url = createRouterGridUrlState(router, NAMES);
    const texts = new Map([
      ["q", '"quoted"'],
      ["v", "1"],
      ["size", "true"],
      ["page", "{oops"],
      ["f", "[1, 2]"],
    ]);
    url.write(texts, { replace: false });
    await waitFor(() => expect(url.read().size).toBe(5));
    expect(url.read()).toEqual(texts);
  });

  it("adds a history entry, or replaces the current one, and tells of every change, Back too", async () => {
    const router = await routerAt("/deals");
    const url = createRouterGridUrlState(router, NAMES);
    const heard: string[] = [];
    const stop = url.subscribe((params) => heard.push(params.get("q") ?? ""));
    url.write(new Map([["q", "m"]]), { replace: false });
    await waitFor(() => expect(heard).toEqual(["m"]));
    url.write(new Map([["q", "mi"]]), { replace: true });
    await waitFor(() => expect(heard).toEqual(["m", "mi"]));
    router.history.back();
    await waitFor(() => expect(heard).toEqual(["m", "mi", ""]));
    stop();
    url.write(new Map([["q", "x"]]), { replace: false });
    await waitFor(() => expect(url.read().get("q")).toBe("x"));
    expect(heard).toHaveLength(3);
  });

  it("carries the parameters of a whole grid query unchanged", async () => {
    const router = await routerAt("/deals?tab=open");
    const url = createRouterGridUrlState(router, NAMES);
    const defaults = emptyGridQuery(20);
    const query: GridQuery = {
      ...defaults,
      search: "2026",
      filter: { kind: "group", combinator: "and", children: [{ kind: "condition", field: "page", operator: "gt", value: 2 }] },
      pagination: { kind: "offset", pageIndex: 1, pageSize: 50 },
    };
    url.write(encodeGridQueryParams(query, defaults), { replace: false });
    await waitFor(() => expect(url.read().get("q")).toBe("2026"));
    expect(url.read()).toEqual(encodeGridQueryParams(query, defaults));
  });
});

describe("useGridUrlState", () => {
  it("gives a component the address bar of its router", async () => {
    const router = await routerAt("/deals?q=milk&tab=open");
    render(<RouterProvider router={router} />);
    expect(await screen.findByText('[["q","milk"]]')).toBeDefined();
  });
});

describe("gridUrlParamsOf", () => {
  it("gives the grid's parameters of a parsed search as the text the grid wrote, and nothing else", () => {
    expect([...gridUrlParamsOf({ q: "milk", page: 2, f: ["&"], utm: "mail", size: undefined }, NAMES)]).toEqual([
      ["q", "milk"],
      ["f", '["&"]'],
      ["page", "2"],
    ]);
  });
});
