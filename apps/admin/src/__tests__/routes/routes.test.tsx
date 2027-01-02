import { RouterProvider } from "@tanstack/react-router";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { todo } from "../../../../../packages/query/test/fixtures";
import { browserFetch, DemoApi } from "../../../../../packages/query/test/stub-api";
import { signInBrowser, signOutBrowser } from "../../../test/auth/sessions";
import { unmatchedMedia } from "../../../test/match-media";
import { getExamples } from "../../features/showcase/plain-examples";
import { getRouter } from "../../router";

vi.mock("@tanstack/react-query-devtools", () => ({ ReactQueryDevtools: () => null }));

let api: DemoApi;

/** Renders the whole application at `path`; the root route owns the document, so it mounts there. */
const visit = (path: string): void => {
  window.history.replaceState(null, "", path);
  render(<RouterProvider router={getRouter()} />, { container: document });
};

beforeEach(async () => {
  await signInBrowser("admin");
  api = new DemoApi([todo(2, { title: "Buy oats", done: true }), todo(1, { title: "Call Ann" })]);
  vi.stubEnv("SSR", false);
  vi.stubGlobal("fetch", browserFetch(api));
  vi.stubGlobal("scrollTo", () => {});
  vi.stubGlobal("matchMedia", unmatchedMedia);
});

afterEach(() => {
  cleanup();
  signOutBrowser();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("admin routes", () => {
  it("shows the API status and leads to the components", async () => {
    visit("/");

    expect(await screen.findByText("API status: ok")).toBeDefined();
    await waitFor(() => expect(document.title).toBe("TanStack Nest Expo Starter admin"));
    await userEvent.click(screen.getByRole("link", { name: "Browse components" }));

    expect(await screen.findByRole("heading", { name: "Components" })).toBeDefined();
  });

  it("says when the API is unreachable", async () => {
    api.reachable = false;
    visit("/");

    expect(await screen.findByText("API status: unreachable")).toBeDefined();
  });

  // The built server is asked only for the pages anyone may open (test/ssr): nobody can sign in there until #41. This
  // checks here, signed in through the fake, what its test of the todos with the API down checked there.
  it.each(["/todos", "/todos?tab=todos"])("still opens %s when the API is unreachable", async (path) => {
    api.reachable = false;
    visit(path);

    expect(await screen.findByRole("heading", { level: 1, name: "Todos" })).toBeDefined();
    expect(await screen.findByText("API: unreachable")).toBeDefined();
  });

  it("shows the todos that match the address, and writes new filters to it", async () => {
    visit("/todos?tab=todos&done=true");

    // Each todo is drawn twice, as a table row and as a phone card (the switch is CSS only), so rows are looked up.
    expect(await screen.findByRole("row", { name: /Buy oats/ })).toBeDefined();
    expect(screen.queryByRole("row", { name: /Call Ann/ })).toBeNull();
    await waitFor(() => expect(document.title).toBe("Todos | TanStack Nest Expo Starter admin"));
    fireEvent.click(screen.getByRole("combobox", { name: /^Status/ }));
    // Chosen with Enter: jsdom has no pointer sequence for a click to select.
    fireEvent.keyDown(await screen.findByRole("option", { name: "All" }), { key: "Enter" });

    expect(await screen.findByRole("row", { name: /Call Ann/ })).toBeDefined();
    expect(window.location.search).toBe("?tab=todos");
  });

  it("keeps the place before a search, and makes all of the typing one step", async () => {
    visit("/todos?tab=todos&page=2&sort=title");
    // The search landmark has the same name as its field, so the field is found by its role.
    const search = await screen.findByRole("searchbox", { name: "Search todos" });
    await screen.findByRole("heading", { name: "All todos" });
    const steps = window.history.length;
    const text = (): string | null => new URLSearchParams(window.location.search).get("text");

    fireEvent.change(search, { target: { value: "bu" } });
    await waitFor(() => expect(text()).toBe("bu"));
    fireEvent.change(search, { target: { value: "buy" } });
    await waitFor(() => expect(text()).toBe("buy"));
    expect(window.history.length).toBe(steps + 1);

    window.history.back();
    await waitFor(() => expect(window.location.search).toBe("?tab=todos&page=2&sort=title"));
    await waitFor(() => expect(screen.getByRole<HTMLInputElement>("searchbox", { name: "Search todos" }).value).toBe(""));

    fireEvent.change(search, { target: { value: "ann" } });
    await waitFor(() => expect(text()).toBe("ann"));
    window.history.back();
    await waitFor(() => expect(window.location.search).toBe("?tab=todos&page=2&sort=title"));
  });

  it("shows a message when a change of a todo fails", async () => {
    api.refusesChanges = true;
    visit("/todos?tab=todos");
    const row = await screen.findByRole("row", { name: /Call Ann/ });
    fireEvent.click(within(row).getByRole("button", { name: "Open the menu of Call Ann" }));
    fireEvent.click(within(await screen.findByRole("menu")).getByRole("menuitem", { name: /^Mark as done/ }));

    const { textContent } = await screen.findByRole("alert");
    expect(textContent).toContain("Your change was not saved");
    expect(textContent).toContain("The list is locked");
  });

  it("lists the documented components and, apart, the families that only have examples", async () => {
    visit("/components");

    await screen.findByRole("heading", { name: "Components" });

    expect(screen.getByRole("link", { name: /^Button\b/ }).getAttribute("href")).toBe("/components/button");
    expect(screen.getByRole("link", { name: `sonner${getExamples("sonner").length}` })).toBeDefined();
    expect(screen.queryByRole("link", { name: `button${getExamples("button").length}` })).toBeNull();
  });

  it("previews each example of a family without documentation", async () => {
    visit("/components/sonner");

    await screen.findByRole("heading", { level: 1, name: "sonner" });

    expect(screen.getAllByRole("heading", { level: 2 }).map((title) => title.textContent)).toEqual(
      getExamples("sonner").map((example) => example.name),
    );
  });

  it("shows a documented component with its features, guidelines and a way to its docs", async () => {
    visit("/components/aspect-ratio");

    await screen.findByRole("heading", { level: 1, name: "AspectRatio" });
    await waitFor(() => expect(document.title).toBe("AspectRatio | TanStack Nest Expo Starter admin"));
    expect(await screen.findByRole("heading", { name: /Do.+Don.t/i })).toBeDefined();
    await userEvent.click(screen.getAllByRole("link", { name: /docs|API/i }).at(0) ?? document.body);

    await waitFor(() => expect(document.title).toBe("AspectRatio docs | TanStack Nest Expo Starter admin"));
    expect(await screen.findByRole("table", { name: "AspectRatio props" })).toBeDefined();
  });

  it("has no docs page for a family without documentation", async () => {
    visit("/components/sonner/docs");

    expect(await screen.findByRole("heading", { name: "404" })).toBeDefined();
  });

  it.each(["/components/no-such-family", "/nowhere"])("explains that %s is missing", async (path) => {
    visit(path);

    expect(await screen.findByRole("heading", { name: "404" })).toBeDefined();
  });
});
