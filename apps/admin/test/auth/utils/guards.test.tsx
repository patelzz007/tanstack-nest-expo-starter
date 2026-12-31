import type { AnyRoute } from "@tanstack/react-router";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { PAGE_ACCESS } from "../../../src/features/auth/application/access";
import { requireAdmin } from "../../../src/features/auth/utils/guards";
import { getRouter } from "../../../src/router";
import { address, resetBrowser, stubBrowser, visit } from "../app";
import { signInBrowser } from "../sessions";

vi.mock("@tanstack/react-query-devtools", () => ({ ReactQueryDevtools: () => null }));

beforeEach(stubBrowser);
afterEach(resetBrowser);

/** Whether `route` or a route above it, such as the layout of the account pages, lets only admins in. */
function isGuarded(route: AnyRoute): boolean {
  if (route.options.beforeLoad === requireAdmin) return true;
  return route.isRoot ? false : isGuarded(route.parentRoute);
}

describe("who may open which admin page", () => {
  it("names every route of the router, so that none goes out unguarded by mistake", () => {
    const routes = Object.entries(getRouter().routesByPath);

    expect(routes.map(([path]) => path).toSorted()).toEqual([...PAGE_ACCESS.keys()].toSorted());
    for (const [path, route] of routes) {
      expect([path, isGuarded(route)]).toEqual([path, PAGE_ACCESS.get(path) === "admin"]);
    }
  });

  it.each(["/", "/todos?tab=todos"])("sends someone signed out from %s to sign in, and back after", async (path) => {
    visit(path);

    const returnTo = path === "/" ? "" : `?${new URLSearchParams({ returnTo: path }).toString()}`;
    await waitFor(() => expect(address()).toBe(`/auth/login${returnTo}`));
  });

  it.each(["/todos/", "/account/security/"])("guards %s with its trailing slash too", async (path) => {
    visit(path);

    await waitFor(() => expect(address()).toBe(`/auth/login?returnTo=${encodeURIComponent(path)}`));
  });

  it.each([
    ["/todos/", "Todos"],
    ["/account/security/", "Security"],
  ])("opens %s with its trailing slash for an admin", async (path, heading) => {
    await signInBrowser("admin");
    visit(path);

    expect(await screen.findByRole("heading", { level: 1, name: heading })).toBeDefined();
    expect([path.slice(0, -1), path]).toContain(address());
  });

  it("lets anyone browse the components", async () => {
    visit("/components");

    expect(await screen.findByRole("heading", { level: 1, name: "Components" })).toBeDefined();
    expect(address()).toBe("/components");
  });
});

describe("an account without the admin role", () => {
  beforeEach(async () => {
    await signInBrowser("user");
  });

  it("is told it has no access, and can sign out to use another account", async () => {
    visit("/todos?tab=todos");

    expect(await screen.findByRole("heading", { level: 1, name: "This account has no admin access" })).toBeDefined();
    expect(address()).toBe("/auth/no-access?returnTo=%2Ftodos%3Ftab%3Dtodos");
    expect(screen.getByText("alex@example.com")).toBeDefined();
    expect(document.title).toBe("No admin access | TanStack Nest Expo Starter admin");
    await userEvent.click(screen.getByRole("button", { name: "Sign out" }));

    await waitFor(() => expect(address()).toBe("/auth/login?returnTo=%2Ftodos%3Ftab%3Dtodos"));
    expect(document.cookie).not.toContain("admin_test_session");
  });

  it("sees it on the admin app's brand panel, with a theme toggle", async () => {
    visit("/auth/no-access");

    const panel = await screen.findByRole("complementary");
    expect(panel.textContent).toContain("Run your product from one place.");
    expect(panel.textContent).toContain("Invitation only");
    expect(panel.textContent).toContain("© TanStack Nest Expo Starter");
    expect(panel.textContent).not.toMatch(/\d{4}/u);
    await userEvent.click(await screen.findByRole("button", { name: "Switch to the dark theme" }));

    await waitFor(() => expect(document.documentElement.classList.contains("dark")).toBe(true));
    expect(screen.getByRole("button", { name: "Switch to the Nord theme" })).toBeDefined();
  });

  it("can still browse the components from there", async () => {
    visit("/auth/no-access");
    await userEvent.click(await screen.findByRole("link", { name: "Browse components" }));

    expect(await screen.findByRole("heading", { level: 1, name: "Components" })).toBeDefined();
  });
});

describe("the no-access page", () => {
  it("sends an admin on to the page they asked for", async () => {
    await signInBrowser("admin");
    visit("/auth/no-access?returnTo=%2Ftodos%3Ftab%3Dtodos");

    await waitFor(() => expect(address()).toBe("/todos?tab=todos"));
  });

  it("sends someone signed out to sign in, keeping the page they asked for", async () => {
    visit("/auth/no-access?returnTo=%2Ftodos");

    await waitFor(() => expect(address()).toBe("/auth/login?returnTo=%2Ftodos"));
  });

  it("drops a page to return to on another site", async () => {
    visit("/auth/no-access?returnTo=https%3A%2F%2Fevil.example");

    await waitFor(() => expect(address()).toBe("/auth/login"));
  });
});
