/** @vitest-environment jsdom */
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StrictMode } from "react";
import { describe, expect, it, vi } from "vite-plus/test";

import { AUTH_MESSAGES, type AuthStep, signInWithMagicLink, verifyEmail } from "../../src/index";
import { DEMO_EMAILS, DEMO_EXPIRED_TOKEN, demoTokenFor } from "../../src/mock/index";
import { OpenLinkPanel } from "../../src/web/open-link-panel";
import { accessibilityViolations } from "../axe";
import { deferred, mockGateway } from "./support";

describe("OpenLinkPanel", () => {
  it("says it is opening the link while it waits, and passes axe", async () => {
    const answer = deferred<AuthStep>();
    const { container } = render(
      <OpenLinkPanel actions={{ open: () => answer.promise }} onNextStep={vi.fn()} copy={{ opening: "Signing you in…" }} />,
    );

    expect(screen.getByRole("status")).toHaveTextContent("Signing you in…");
    expect(await accessibilityViolations(container)).toEqual([]);
    await act(async () => answer.resolve({ kind: "linkExpired", message: AUTH_MESSAGES.linkExpired }));
  });

  it("opens the link once, even when React runs its effects twice, and signs in", async () => {
    const gateway = mockGateway();
    const token = demoTokenFor("magicLink", DEMO_EMAILS.signsIn, Date.now());
    const open = vi.fn<() => Promise<AuthStep>>(() => signInWithMagicLink(gateway, token));
    const onNextStep = vi.fn<(step: AuthStep) => void>();

    render(
      <StrictMode>
        <OpenLinkPanel actions={{ open }} onNextStep={onNextStep} />
      </StrictMode>,
    );

    await waitFor(() => expect(onNextStep).toHaveBeenCalledWith(expect.objectContaining({ kind: "go" })));
    expect(open).toHaveBeenCalledOnce();
  });

  it("hands an expired verification link on, for the app to offer a new one", async () => {
    const gateway = mockGateway();
    const onNextStep = vi.fn<(step: AuthStep) => void>();

    render(<OpenLinkPanel actions={{ open: () => verifyEmail(gateway, DEMO_EXPIRED_TOKEN) }} onNextStep={onNextStep} />);

    await waitFor(() => expect(onNextStep).toHaveBeenCalledWith({ kind: "linkExpired", message: AUTH_MESSAGES.linkExpired }));
  });

  it("says when the server cannot be reached, offers to try again, and passes axe", async () => {
    const answers: AuthStep[] = [{ kind: "error", message: AUTH_MESSAGES.unavailable }];
    const open = vi.fn<() => Promise<AuthStep>>(async () => answers.shift() ?? { kind: "twoFactor", challenge: "c" });
    const onNextStep = vi.fn<(step: AuthStep) => void>();
    const { container } = render(<OpenLinkPanel actions={{ open }} onNextStep={onNextStep} />);

    expect(await screen.findByRole("alert")).toHaveTextContent(AUTH_MESSAGES.unavailable);
    expect(await accessibilityViolations(container)).toEqual([]);
    await userEvent.setup().click(screen.getByRole("button", { name: "Try again" }));

    await waitFor(() => expect(onNextStep).toHaveBeenCalledWith({ kind: "twoFactor", challenge: "c" }));
    expect(open).toHaveBeenCalledTimes(2);
  });
});
