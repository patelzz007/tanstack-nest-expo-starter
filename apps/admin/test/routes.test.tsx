import { RouterProvider } from "@tanstack/react-router";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { getExamples } from "../src/lib/examples";
import { getRouter } from "../src/router";
import { getHealth } from "../src/server/health";

vi.mock("../src/server/health", () => ({ getHealth: vi.fn() }));

vi.stubGlobal("scrollTo", () => {});
vi.stubGlobal("matchMedia", () => ({
  matches: false,
  addEventListener: () => {},
  removeEventListener: () => {},
}));

/** Renders the whole application at `path`; the root route owns the document, so it mounts there. */
const visit = (path: string): void => {
  window.history.replaceState(null, "", path);
  render(<RouterProvider router={getRouter()} />, { container: document });
};

afterEach(() => {
  cleanup();
});

describe("admin routes", () => {
  it("shows the API status and leads to the components", async () => {
    vi.mocked(getHealth).mockResolvedValue({
      status: "ok",
      uptime: 1,
      timestamp: 1_767_323_045_000,
    });
    visit("/");

    expect(await screen.findByText("API status: ok")).toBeDefined();
    await waitFor(() => expect(document.title).toBe("TanStack Nest Expo Starter admin"));
    await userEvent.click(screen.getByRole("button", { name: "Browse components" }));

    expect(await screen.findByRole("heading", { name: "Components" })).toBeDefined();
  });

  it("says when the API is unreachable", async () => {
    vi.mocked(getHealth).mockResolvedValue(null);

    visit("/");

    expect(await screen.findByText("API status: unreachable")).toBeDefined();
  });

  it("lists the documented components and, apart, the families that only have examples", async () => {
    visit("/components");

    await screen.findByRole("heading", { name: "Components" });

    expect(screen.getByRole("link", { name: /^Button\b/ }).getAttribute("href")).toBe("/components/button");
    expect(screen.getByRole("link", { name: `data-grid${getExamples("data-grid").length}` })).toBeDefined();
    expect(screen.queryByRole("link", { name: `button${getExamples("button").length}` })).toBeNull();
  });

  it("previews each example of a family without documentation", async () => {
    visit("/components/data-grid");

    await screen.findByRole("heading", { level: 1, name: "data-grid" });

    expect(screen.getAllByRole("heading", { level: 2 }).map((title) => title.textContent)).toEqual(
      getExamples("data-grid").map((example) => example.name),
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
    visit("/components/data-grid/docs");

    expect(await screen.findByRole("heading", { name: "404" })).toBeDefined();
  });

  it.each(["/components/no-such-family", "/nowhere"])("explains that %s is missing", async (path) => {
    visit(path);

    expect(await screen.findByRole("heading", { name: "404" })).toBeDefined();
  });
});
