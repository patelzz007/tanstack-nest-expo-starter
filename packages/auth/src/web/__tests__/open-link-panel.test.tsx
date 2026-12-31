/** @vitest-environment jsdom */
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StrictMode } from "react";
import { describe, expect, it, vi } from "vite-plus/test";

import { accessibilityViolations } from "../../../test/axe";
import { deferred, fakeGateway } from "../../../test/web/support";
import { AUTH_MESSAGES, type AuthStep, signInWithMagicLink, verifyEmail } from "../../index";
import { TEST_EMAILS, TEST_EXPIRED_TOKEN, testTokenFor } from "../../testing/index";
import { OpenLinkPanel } from "../open-link-panel";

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
    const gateway = fakeGateway();
    const token = testTokenFor("magicLink", TEST_EMAILS.signsIn, Date.now());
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
    const gateway = fakeGateway();
    const onNextStep = vi.fn<(step: AuthStep) => void>();

    render(<OpenLinkPanel actions={{ open: () => verifyEmail(gateway, TEST_EXPIRED_TOKEN) }} onNextStep={onNextStep} />);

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

  describe("for someone already signed in", () => {
    it("asks first and leaves the link unopened, and passes axe", async () => {
      const open = vi.fn<() => Promise<AuthStep>>();
      const onStaySignedIn = vi.fn<() => void>();
      const { container } = render(
        <OpenLinkPanel actions={{ open }} onNextStep={vi.fn()} signedInAs="alex@example.com" onStaySignedIn={onStaySignedIn} />,
      );

      expect(
        screen.getByText(
          "You are signed in as alex@example.com. Opening this link signs you in with the account it was sent to.",
        ),
      ).toBeInTheDocument();
      expect(screen.queryByRole("status")).not.toBeInTheDocument();
      expect(open).not.toHaveBeenCalled();
      expect(await accessibilityViolations(container)).toEqual([]);

      await userEvent.setup().click(screen.getByRole("button", { name: "Stay signed in as alex@example.com" }));
      expect(onStaySignedIn).toHaveBeenCalledOnce();
      expect(open).not.toHaveBeenCalled();
    });

    it("opens the link once on Continue", async () => {
      const gateway = fakeGateway();
      const token = testTokenFor("magicLink", TEST_EMAILS.twoFactor, Date.now());
      const open = vi.fn<() => Promise<AuthStep>>(() => signInWithMagicLink(gateway, token));
      const onNextStep = vi.fn<(step: AuthStep) => void>();
      render(
        <StrictMode>
          <OpenLinkPanel actions={{ open }} onNextStep={onNextStep} signedInAs="alex@example.com" onStaySignedIn={vi.fn()} />
        </StrictMode>,
      );

      await userEvent.setup().click(screen.getByRole("button", { name: "Continue" }));

      await waitFor(() => expect(onNextStep).toHaveBeenCalledWith(expect.objectContaining({ kind: "twoFactor" })));
      expect(open).toHaveBeenCalledOnce();
    });

    it("takes other words", () => {
      render(
        <OpenLinkPanel
          actions={{ open: vi.fn() }}
          onNextStep={vi.fn()}
          signedInAs="a@example.com"
          onStaySignedIn={vi.fn()}
          copy={{ continue: "Use the link", stay: (email) => `Keep ${email}`, signedInAs: (email) => `Hello ${email}` }}
        />,
      );

      expect(screen.getByText("Hello a@example.com")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Use the link" })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Keep a@example.com" })).toBeInTheDocument();
    });
  });
});
