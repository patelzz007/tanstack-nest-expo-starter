import { DEMO_INVITE_TOKEN } from "@repo/auth/mock";
import { DEMO_BANNER_MESSAGE } from "@repo/auth/web/demo-banner";
import { screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { address, resetBrowser, stubBrowser, visit } from "./app";
import { signInBrowser } from "./sessions";

vi.mock("@tanstack/react-query-devtools", () => ({ ReactQueryDevtools: () => null }));

beforeEach(stubBrowser);
afterEach(resetBrowser);

describe("the demo banner", () => {
  it.each([
    "/auth/login",
    "/auth/2fa?challenge=mock.abc",
    "/auth/forgot-password",
    "/auth/reset-password",
    "/auth/magic-link?email=admin%40example.com",
    `/auth/accept-invite?token=${DEMO_INVITE_TOKEN}`,
  ])("stays on %s while the mock signs in", async (path) => {
    visit(path);

    expect((await screen.findByRole("note")).textContent).toBe(DEMO_BANNER_MESSAGE);
    expect(address().startsWith(path.split("?").at(0) ?? path)).toBe(true);
  });

  it("stays on the no-access page too", async () => {
    await signInBrowser("user");
    visit("/auth/no-access");

    expect((await screen.findByRole("note")).textContent).toBe(DEMO_BANNER_MESSAGE);
  });

  it.each(["/account", "/account/security"])("stays on %s too", async (path) => {
    await signInBrowser("admin");
    visit(path);

    expect((await screen.findByRole("note")).textContent).toBe(DEMO_BANNER_MESSAGE);
  });
});
