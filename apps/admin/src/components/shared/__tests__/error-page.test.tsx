// When the sign-in service does not answer, every page fails as the root reads the session. The fake always answers,
// so this file wraps the gateway the app builds and has it fail the first time it is asked.
import type { AuthGateway } from "@repo/auth";
import type { Session } from "@repo/contracts";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { accessibilityViolations } from "../../../../../../packages/ui/test/axe";
import { resetBrowser, stubBrowser, visit } from "../../../../test/auth/app";

vi.mock("@tanstack/react-query-devtools", () => ({ ReactQueryDevtools: () => null }));
vi.mock("../../../features/auth/infrastructure/auth-gateway", async (load) => {
  const real = await load<{ readonly startAuthGateway: () => AuthGateway }>();
  let failures = 1;
  return {
    ...real,
    startAuthGateway: (): AuthGateway => {
      const gateway = real.startAuthGateway();
      return {
        ...gateway,
        getSession: async (): Promise<Session | null> => {
          if (failures > 0) {
            failures -= 1;
            throw new Error("upstream timed out at 10.0.0.7");
          }
          return gateway.getSession();
        },
      };
    },
  };
});

beforeEach(stubBrowser);
afterEach(resetBrowser);

describe("a page that cannot be loaded", () => {
  it("says so plainly, keeps a title, and loads the page again on Try again", async () => {
    visit("/components");

    expect(await screen.findByRole("heading", { level: 1, name: "This page could not be loaded" })).toBeDefined();
    await waitFor(() => expect(document.title).toBe("Something went wrong | TanStack Nest Expo Starter admin"));
    expect(document.body.textContent).not.toContain("10.0.0.7");
    expect(screen.getByRole("link", { name: "Go to the home page" }).getAttribute("href")).toBe("/");
    expect(await accessibilityViolations(document.body)).toEqual([]);

    await userEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(await screen.findByRole("heading", { level: 1, name: "Components" })).toBeDefined();
  });
});
