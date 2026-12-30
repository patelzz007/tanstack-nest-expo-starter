import { DEMO_BANNER_MESSAGE } from "@repo/auth/web/demo-banner";
import { screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { here, startBrowser, stopBrowser, visit } from "./app";
import { signInBrowser } from "./session";

vi.mock("@tanstack/react-query-devtools", () => ({ ReactQueryDevtools: () => null }));

beforeEach(() => {
  startBrowser();
  document.elementFromPoint = (): null => null;
});
afterEach(stopBrowser);

describe("the demo banner", () => {
  it.each([
    "/auth/login",
    "/auth/register",
    "/auth/forgot-password",
    "/auth/2fa?challenge=mock.abc",
    "/auth/reset-password",
    "/auth/verify-email",
    "/auth/magic-link",
  ])("stays on %s while the mock signs in", async (path) => {
    visit(path);

    const banner = await screen.findByRole("note");
    expect(banner.textContent).toContain(DEMO_BANNER_MESSAGE);
    expect(here().startsWith(path.split("?").at(0) ?? path)).toBe(true);
  });

  it.each(["/account", "/account/security"])("stays on %s too", async (path) => {
    await signInBrowser();
    visit(path);

    expect((await screen.findByRole("note")).textContent).toContain(DEMO_BANNER_MESSAGE);
  });
});
