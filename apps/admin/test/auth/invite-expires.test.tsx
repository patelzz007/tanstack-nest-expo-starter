// An invitation can stop working while its page is open, when another admin withdraws it or it runs out. The mock keeps
// the demo invitation open for ever, so this file wraps the gateway the app builds and has it refuse the accept.
import type { AuthGateway, LinkSignInOutcome } from "@repo/auth";
import { DEMO_INVITE_TOKEN } from "@repo/auth/mock";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { resetBrowser, stubBrowser, visit } from "./app";

vi.mock("@tanstack/react-query-devtools", () => ({ ReactQueryDevtools: () => null }));
vi.mock("../../src/features/auth/infrastructure/auth-gateway", async (load) => {
  const real = await load<{ readonly startAuthGateway: () => AuthGateway }>();
  return {
    ...real,
    startAuthGateway: (): AuthGateway => ({
      ...real.startAuthGateway(),
      acceptInvite: async (): Promise<LinkSignInOutcome> => ({ kind: "expired" }),
    }),
  };
});

beforeEach(stubBrowser);
afterEach(resetBrowser);

describe("an invitation that expires while its page is open", () => {
  it("says so in place of the form", async () => {
    visit(`/auth/accept-invite?token=${DEMO_INVITE_TOKEN}`);
    await userEvent.type(await screen.findByRole("textbox", { name: "Full name" }), "Sam Okafor");
    await userEvent.type(screen.getByLabelText("Password"), "Correct-horse-battery-8x");
    await userEvent.type(screen.getByLabelText("Confirm password"), "Correct-horse-battery-8x{Enter}");

    expect(await screen.findByRole("heading", { level: 1, name: "This invitation has expired" })).toBeDefined();
  });
});
