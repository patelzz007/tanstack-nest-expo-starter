import { RouterProvider } from "@tanstack/react-router";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { getRouter } from "../src/router";
import { getHealth } from "../src/server/health";

vi.mock("../src/server/health", () => ({ getHealth: vi.fn() }));

vi.stubGlobal("scrollTo", () => {});

/** Renders the whole application at `path`; the root route owns the document, so it mounts there. */
const visit = (path: string): void => {
  window.history.replaceState(null, "", path);
  render(<RouterProvider router={getRouter()} />, { container: document });
};

afterEach(() => {
  cleanup();
});

describe("web routes", () => {
  it("shows the API status on the home page", async () => {
    vi.mocked(getHealth).mockResolvedValue({
      status: "ok",
      uptime: 1,
      timestamp: 1_767_323_045_000,
    });

    visit("/");

    expect(await screen.findByText("API status: ok")).toBeDefined();
    expect(screen.getByRole("button", { name: "Button" })).toBeDefined();
    await waitFor(() => expect(document.title).toBe("TanStack Nest Expo Starter"));
  });

  it("says when the API is unreachable", async () => {
    vi.mocked(getHealth).mockResolvedValue(null);

    visit("/");

    expect(await screen.findByText("API status: unreachable")).toBeDefined();
  });

  it("explains an unknown address", async () => {
    visit("/nowhere");

    expect(await screen.findByRole("heading", { name: "404" })).toBeDefined();
  });
});
