import { RouterProvider } from "@tanstack/react-router";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { getRouter } from "../src/router";

vi.mock("@tanstack/react-query-devtools", () => ({ ReactQueryDevtools: () => null }));

beforeEach(() => {
  vi.stubEnv("SSR", false);
  vi.stubGlobal("scrollTo", () => {});
});

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

/** Opens the whole application at `path`. */
const visit = (path: string): void => {
  window.history.replaceState(null, "", path);
  render(<RouterProvider router={getRouter()} />, { container: document });
};

describe("the terms and the privacy policy", () => {
  it("are placeholders that lead to each other", async () => {
    visit("/terms");
    expect(await screen.findByRole("heading", { level: 1, name: "Terms of use" })).toBeDefined();

    fireEvent.click(screen.getByRole("link", { name: "privacy policy" }));
    expect(await screen.findByRole("heading", { level: 1, name: "Privacy policy" })).toBeDefined();
    expect(window.location.pathname).toBe("/privacy");

    fireEvent.click(screen.getByRole("link", { name: "terms of use" }));
    expect(await screen.findByRole("heading", { level: 1, name: "Terms of use" })).toBeDefined();
  });
});
