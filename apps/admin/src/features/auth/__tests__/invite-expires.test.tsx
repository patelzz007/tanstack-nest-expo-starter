// An invitation can stop working while its page is open, when another admin withdraws it or it runs out. The fake keeps
// its invitation open for ever, so this file wraps the tests' fake gateway and has it refuse the accept.
import type { AuthGateway, LinkSignInOutcome } from "@repo/auth";
import { TEST_INVITE_TOKEN } from "@repo/auth/testing";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { resetBrowser, stubBrowser, visit } from "../../../../test/auth/app";

vi.mock("@tanstack/react-query-devtools", () => ({ ReactQueryDevtools: () => null }));
vi.mock("../infrastructure/auth-gateway", async () => {
  const { startFakeAuthGateway } = await import("../../../../test/auth/fake-gateway");
  return {
    startAuthGateway: (): AuthGateway => ({
      ...startFakeAuthGateway(),
      acceptInvite: async (): Promise<LinkSignInOutcome> => ({ kind: "expired" }),
    }),
  };
});

beforeEach(stubBrowser);
afterEach(resetBrowser);

describe("an invitation that expires while its page is open", () => {
  it("says so in place of the form", async () => {
    visit(`/auth/accept-invite?token=${TEST_INVITE_TOKEN}`);
    await userEvent.type(await screen.findByRole("textbox", { name: "Full name" }), "Sam Okafor");
    await userEvent.type(screen.getByLabelText("Password"), "Fake-gateway-passphrase-8x");
    await userEvent.type(screen.getByLabelText("Confirm password"), "Fake-gateway-passphrase-8x{Enter}");

    expect(await screen.findByRole("heading", { level: 1, name: "This invitation has expired" })).toBeDefined();
  });
});
