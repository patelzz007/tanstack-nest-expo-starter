// Once the API signs in (#41), the gateway's mode is "live" and no page says it is a demo. The API does not exist yet,
// so this file relabels the mock the app builds as live.
import type { AuthGateway } from "@repo/auth";
import { screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { resetBrowser, stubBrowser, visit } from "./app";
import { signInBrowser } from "./sessions";

vi.mock("@tanstack/react-query-devtools", () => ({ ReactQueryDevtools: () => null }));
vi.mock("../../src/features/auth/infrastructure/auth-gateway", async (load) => {
  const real = await load<{ readonly startAuthGateway: () => AuthGateway }>();
  return { ...real, startAuthGateway: (): AuthGateway => ({ ...real.startAuthGateway(), mode: "live" }) };
});

beforeEach(stubBrowser);
afterEach(resetBrowser);

describe("the demo banner once the API signs in", () => {
  it("is gone from the sign-in page, with the demo notes", async () => {
    visit("/auth/login");

    expect(await screen.findByRole("heading", { level: 1, name: "Sign in to admin" })).toBeDefined();
    expect(screen.queryByRole("note")).toBeNull();
    expect(screen.queryByText("Demo mode")).toBeNull();
  });

  it("is gone from the account pages", async () => {
    await signInBrowser("admin");
    visit("/account");

    expect(await screen.findByRole("heading", { level: 1, name: "Account" })).toBeDefined();
    expect(screen.queryByRole("note")).toBeNull();
  });
});
