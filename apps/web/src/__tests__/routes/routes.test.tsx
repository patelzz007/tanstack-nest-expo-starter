import { RouterProvider } from "@tanstack/react-router";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { todo } from "../../../../../packages/query/test/fixtures";
import { browserFetch, DemoApi } from "../../../../../packages/query/test/stub-api";
import { signInBrowser, signOutBrowser } from "../../../test/auth/session";
import { getRouter } from "../../router";

vi.mock("@tanstack/react-query-devtools", () => ({ ReactQueryDevtools: () => null }));

let api: DemoApi;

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

  it("takes its filters from the address", async () => {
    visit("/todos?text=buy&done=true");

    expect(await screen.findByText("Buy oats")).toBeDefined();
    expect(screen.queryByText("Buy milk")).toBeNull();
    expect(screen.getByRole<HTMLInputElement>("textbox", { name: "Search todos" }).value).toBe("buy");
    expect(await screen.findByText("API: ok, running for 2 minutes")).toBeDefined();
  });

  it("writes its filters to the address: a filter and a search are each a step to go back from", async () => {
    visit("/todos");
    await screen.findByText("Buy milk");
    const steps = window.history.length;

    fireEvent.click(screen.getByRole("combobox", { name: /Status/ }));
    const toDo = await screen.findByRole("option", { name: "To do" });
    // The list only takes a click that started on the option.
    fireEvent.pointerDown(toDo);
    fireEvent.click(toDo);
    await waitFor(() => expect(window.location.search).toBe("?done=false"));
    expect(window.history.length).toBe(steps + 1);

    fireEvent.change(screen.getByRole("textbox", { name: "Search todos" }), { target: { value: "ann" } });
    await waitFor(() => expect(new URLSearchParams(window.location.search).get("text")).toBe("ann"));
    expect(window.history.length).toBe(steps + 2);
    expect(await screen.findByText("Call Ann")).toBeDefined();
  });

  it("keeps the place before a search, and makes all of the typing one step", async () => {
    visit("/todos?page=2&sort=title");
    const search = await screen.findByRole("textbox", { name: "Search todos" });
    await screen.findByRole("heading", { name: "Todos" });
    const steps = window.history.length;
    const text = (): string | null => new URLSearchParams(window.location.search).get("text");

    fireEvent.change(search, { target: { value: "bu" } });
    await waitFor(() => expect(text()).toBe("bu"));
    fireEvent.change(search, { target: { value: "buy" } });
    await waitFor(() => expect(text()).toBe("buy"));
    expect(window.history.length).toBe(steps + 1);

    window.history.back();
    await waitFor(() => expect(window.location.search).toBe("?page=2&sort=title"));
    await waitFor(() => expect(screen.getByRole<HTMLInputElement>("textbox", { name: "Search todos" }).value).toBe(""));

    fireEvent.change(search, { target: { value: "ann" } });
    await waitFor(() => expect(text()).toBe("ann"));
    window.history.back();
    await waitFor(() => expect(window.location.search).toBe("?page=2&sort=title"));
  });

  // The built server is asked only for the pages anyone may open (test/ssr): nobody can sign in there until #41. These
  // check here, signed in through the fake, what its tests of the todos checked there.
  it("has its own head: title, description, address for search engines, and breadcrumbs", async () => {
    visit("/todos?text=buy");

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
    visit("/todos?sort=title&order=asc&page=2");

    expect(await screen.findByText("Task 11")).toBeDefined();
    expect(screen.getByText("Task 12")).toBeDefined();
    expect(screen.queryByText("Task 10")).toBeNull();
  });

  it("still opens when the API is down, and says the todos could not be loaded", async () => {
    api.reachable = false;
    visit("/todos");

    expect(await screen.findByRole("heading", { level: 1, name: "Todos" })).toBeDefined();
    expect(await screen.findByText(/The todos could not be loaded/u)).toBeDefined();
  });

  it("shows a message when a change fails", async () => {
    api.refusesChanges = true;
    visit("/todos");
    const row = await screen.findByRole("row", { name: /Buy milk/ });
    fireEvent.click(within(row).getByRole("button", { name: "Open the menu of Buy milk" }));
    fireEvent.click(await screen.findByRole("menuitem", { name: /^Mark as done/ }));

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
