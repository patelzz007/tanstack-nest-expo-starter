import type { GridFilterGroup, GridQuery } from "@repo/contracts";
import { encodeGridQueryParams } from "@repo/ui-kit-logic";
import { RouterProvider } from "@tanstack/react-router";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { todo } from "../../../../../packages/query/test/fixtures";
import { browserFetch, DemoApi } from "../../../../../packages/query/test/stub-api";
import { signInBrowser, signOutBrowser } from "../../../test/auth/session";
import { titles } from "../../../test/todos/open-todos";
import { FIRST_TODO_GRID_QUERY } from "../../features/todos/application/todo-grid-query";
import { getRouter } from "../../router";

vi.mock("@tanstack/react-query-devtools", () => ({ ReactQueryDevtools: () => null }));

let api: DemoApi;

/** The todos page at the address of a grid query. */
function addressOf(query: Partial<GridQuery>): string {
  const params = encodeGridQueryParams({ ...FIRST_TODO_GRID_QUERY, ...query }, FIRST_TODO_GRID_QUERY);
  return `/todos?${new URLSearchParams([...params]).toString()}`;
}

/** The status filter with one choice. */
function statusIs(done: boolean): GridFilterGroup {
  return {
    kind: "group",
    combinator: "and",
    children: [{ kind: "condition", field: "done", operator: "eq", value: done }],
  };
}

/** Opens the whole application at `path`; the root route owns the document, so it mounts there. */
const visit = (path: string): void => {
  window.history.replaceState(null, "", path);
  render(<RouterProvider router={getRouter()} />, { container: document });
};

beforeEach(() => {
  api = new DemoApi([todo(3, { title: "Buy milk" }), todo(2, { title: "Buy oats", done: true }), todo(1, { title: "Call Ann" })]);
  vi.stubEnv("SSR", false);
  vi.stubGlobal("fetch", browserFetch(api));
  vi.stubGlobal("scrollTo", () => {});
});

afterEach(() => {
  cleanup();
  signOutBrowser();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("the home page", () => {
  it("shows the API status and leads to the todos", async () => {
    await signInBrowser();
    visit("/");

    expect(await screen.findByText("API status: ok")).toBeDefined();
    await waitFor(() => expect(document.title).toBe("TanStack Nest Expo Starter"));
    fireEvent.click(screen.getByRole("link", { name: "Open the todos" }));

    expect(await screen.findByRole("heading", { name: "Todos" })).toBeDefined();
    await waitFor(() => expect(document.title).toBe("Todos | TanStack Nest Expo Starter"));
  });

  it("says when the API is unreachable", async () => {
    api.reachable = false;
    visit("/");

    expect(await screen.findByText("API status: unreachable")).toBeDefined();
  });
});

describe("the todos page", () => {
  beforeEach(async () => {
    await signInBrowser();
  });

  it("takes the grid's query from the address", async () => {
    visit(addressOf({ search: "buy", filter: statusIs(true) }));

    await waitFor(() => expect(titles()).toEqual(["Buy oats"]));
    expect(screen.getByRole<HTMLInputElement>("searchbox", { name: "Search todos" }).value).toBe("buy");
    expect(await screen.findByText("API: ok, running for 2 minutes")).toBeDefined();
    // The route fetched the linked query, and the grid read the same one from the cache: one read in all.
    expect(api.gridQueries).toEqual([{ ...FIRST_TODO_GRID_QUERY, search: "buy", filter: statusIs(true) }]);
  });

  it("writes the grid's query to the address: a filter is a step to go back from, and typing a search replaces it", async () => {
    visit("/todos");
    await waitFor(() => expect(titles()).toEqual(["Buy milk", "Buy oats", "Call Ann"]));
    const steps = window.history.length;

    fireEvent.click(screen.getByRole("combobox", { name: /^Status/u }));
    fireEvent.keyDown(await screen.findByRole("option", { name: /^To do/u }), { key: "Enter" });
    await waitFor(() => expect(new URLSearchParams(window.location.search).get("f")).toContain("done"));
    expect(window.history.length).toBe(steps + 1);
    await waitFor(() => expect(titles()).toEqual(["Buy milk", "Call Ann"]));

    fireEvent.change(screen.getByRole("searchbox", { name: "Search todos" }), { target: { value: "ann" } });
    await waitFor(() => expect(new URLSearchParams(window.location.search).get("q")).toBe("ann"));
    expect(window.history.length).toBe(steps + 1);
    await waitFor(() => expect(titles()).toEqual(["Call Ann"]));

    window.history.back();
    await waitFor(() => expect(new URLSearchParams(window.location.search).get("f")).toBeNull());
    await waitFor(() => expect(titles()).toEqual(["Buy milk", "Buy oats", "Call Ann"]));
  });

  it("replaces the entry while typing a search, and keeps the other parameters of the address", async () => {
    visit("/todos?utm_source=mail");
    const search = await screen.findByRole("searchbox", { name: "Search todos" });
    await waitFor(() => expect(titles()).toHaveLength(3));
    const steps = window.history.length;
    const text = (): string | null => new URLSearchParams(window.location.search).get("q");

    fireEvent.change(search, { target: { value: "bu" } });
    await waitFor(() => expect(text()).toBe("bu"));
    fireEvent.change(search, { target: { value: "buy" } });
    await waitFor(() => expect(text()).toBe("buy"));
    expect(window.history.length).toBe(steps);
    expect(new URLSearchParams(window.location.search).get("utm_source")).toBe("mail");
  });

  // The built server is asked only for the pages anyone may open (test/ssr): nobody can sign in there until #41. These
  // check here, signed in through the fake, what its tests of the todos checked there.
  it("has its own head: title, description, address for search engines, and breadcrumbs", async () => {
    visit("/todos?q=buy");

    await waitFor(() => expect(document.title).toBe("Todos | TanStack Nest Expo Starter"));
    expect(document.head.querySelector('link[rel="canonical"]')?.getAttribute("href")).toBe("http://localhost:3000/todos");
    expect(document.head.querySelectorAll('meta[name="description"]')).toHaveLength(1);
    expect(document.head.querySelector('script[type="application/ld+json"]')?.textContent).toContain('"BreadcrumbList"');
  });

  it("shows the page and the order in the address", async () => {
    api = new DemoApi(
      Array.from({ length: 12 }, (_, index) => todo(index + 1, { title: `Task ${String(index + 1).padStart(2, "0")}` })),
    );
    vi.stubGlobal("fetch", browserFetch(api));
    visit(
      addressOf({
        sorting: [{ field: "title", direction: "asc", nulls: "last" }],
        pagination: { kind: "offset", pageIndex: 1, pageSize: 10 },
      }),
    );

    await waitFor(() => expect(titles()).toEqual(["Task 11", "Task 12"]));
    expect(api.gridQueries).toHaveLength(1);
  });

  it("still opens when the API is down, and says the todos could not be loaded", async () => {
    api.reachable = false;
    visit("/todos");

    expect(await screen.findByRole("heading", { level: 1, name: "Todos" })).toBeDefined();
    // After the grid's own tries, a second apart and then two.
    expect(await screen.findByRole("button", { name: "Try again" }, { timeout: 10_000 })).toBeDefined();
  });

  it("shows a message when a change fails", async () => {
    api.refusesChanges = true;
    visit("/todos");
    const row = await screen.findByRole("row", { name: /Buy milk/u });
    fireEvent.click(within(row).getByRole("button", { name: "Open the menu of Buy milk" }));
    fireEvent.click(await screen.findByRole("menuitem", { name: /^Mark as done/u }));

    const { textContent } = await screen.findByRole("alert");
    expect(textContent).toContain("Your change was not saved");
    expect(textContent).toContain("The list is locked");
  });
});

describe("an unknown address", () => {
  it("is explained", async () => {
    visit("/nowhere");

    expect(await screen.findByRole("heading", { name: "404" })).toBeDefined();
  });
});
