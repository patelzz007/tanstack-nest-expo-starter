// Looking an invitation up can fail when the server cannot be reached. The fake always answers, so this file wraps the
// tests' fake gateway and has the lookup throw until a test lets it through.
import { AUTH_MESSAGES, type AuthGateway, AuthUnavailableError, type InviteLookup } from "@repo/auth";
import { TEST_INVITE_TOKEN } from "@repo/auth/testing";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { resetBrowser, stubBrowser, visit } from "../../../../test/auth/app";

const server = vi.hoisted(() => ({ isDown: true }));

vi.mock("@tanstack/react-query-devtools", () => ({ ReactQueryDevtools: () => null }));
vi.mock("../infrastructure/auth-gateway", async () => {
  const { startFakeAuthGateway } = await import("../../../../test/auth/fake-gateway");
  return {
    startAuthGateway: (): AuthGateway => {
      const fake = startFakeAuthGateway();
      return {
        ...fake,
        getInvite: async (token: string): Promise<InviteLookup> => {
          if (server.isDown) throw new AuthUnavailableError();
          return fake.getInvite(token);
        },
      };
    },
  };
});

beforeEach(() => {
  stubBrowser();
  server.isDown = true;
});
afterEach(resetBrowser);

describe("an invitation that cannot be looked up", () => {
  it("says why, and opens once Try again reaches the server", async () => {
    visit(`/auth/accept-invite?token=${TEST_INVITE_TOKEN}`);

    expect(await screen.findByRole("heading", { level: 1, name: "This invitation could not be opened" })).toBeDefined();
    expect(screen.getByText(AUTH_MESSAGES.unavailable)).toBeDefined();

    server.isDown = false;
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(await screen.findByRole("heading", { level: 1, name: "Accept your invitation" })).toBeDefined();
  });
});
