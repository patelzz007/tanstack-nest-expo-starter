/** @vitest-environment jsdom */
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vite-plus/test";

import { accessibilityViolations } from "../../../test/axe";
import { deferred, fakeGateway } from "../../../test/web/support";
import { AUTH_MESSAGES, type AuthStep, requestMagicLink, resendVerification } from "../../index";
import { TEST_EMAILS } from "../../testing/index";
import { CheckEmailPanel, type CheckEmailPanelProps } from "../check-email-panel";

/** Renders the panel resending a verification email to `email` unless other actions are given. */
function setup(
  email: string,
  props: Partial<CheckEmailPanelProps> = {},
): { readonly onNextStep: ReturnType<typeof vi.fn<(step: AuthStep) => void>>; readonly container: HTMLElement } {
  const gateway = fakeGateway();
  const onNextStep = vi.fn<(step: AuthStep) => void>();
  const { container } = render(
    <CheckEmailPanel actions={{ resend: () => resendVerification(gateway, email) }} onNextStep={onNextStep} {...props} />,
  );
  return { onNextStep, container };
}

const resend = (): HTMLElement => screen.getByRole("button", { name: "Send it again" });

describe("CheckEmailPanel", () => {
  it("sends the email again and says so in place, the same for any address, and passes axe", async () => {
    const user = userEvent.setup();
    const { onNextStep, container } = setup("someone@example.com");
    expect(screen.getByRole("status")).toBeEmptyDOMElement();

    await user.click(resend());

    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent(AUTH_MESSAGES.verificationResent("someone@example.com")),
    );
    expect(onNextStep).not.toHaveBeenCalled();
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("works for a magic link too", async () => {
    const gateway = fakeGateway();
    render(
      <CheckEmailPanel
        actions={{ resend: () => requestMagicLink(gateway, { email: TEST_EMAILS.signsIn }) }}
        onNextStep={vi.fn()}
      />,
    );

    await userEvent.setup().click(resend());

    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent(AUTH_MESSAGES.magicLinkSent(TEST_EMAILS.signsIn)));
  });

  it("says when there were too many tries, clearing what it said before, and passes axe", async () => {
    const user = userEvent.setup();
    const answers: AuthStep[] = [
      { kind: "checkEmail", email: TEST_EMAILS.signsIn, message: "Sent" },
      { kind: "error", message: AUTH_MESSAGES.tooManyAttempts(60_000) },
    ];
    const { container } = setup(TEST_EMAILS.signsIn, {
      actions: { resend: async () => answers.shift() ?? { kind: "error", message: "" } },
    });

    await user.click(resend());
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Sent"));
    await user.click(resend());

    expect(await screen.findByRole("alert")).toHaveTextContent("Too many attempts. Try again in 1 minute.");
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("says when the server cannot be reached", async () => {
    setup(TEST_EMAILS.offline);

    await userEvent.setup().click(resend());

    expect(await screen.findByRole("alert")).toHaveTextContent(AUTH_MESSAGES.unavailable);
  });

  it("waits while sending, sends once, and hands on any other step", async () => {
    const user = userEvent.setup();
    const answer = deferred<AuthStep>();
    const send = vi.fn<() => Promise<AuthStep>>(() => answer.promise);
    const { onNextStep } = setup(TEST_EMAILS.signsIn, { actions: { resend: send }, copy: { resending: "Sending again…" } });

    await user.click(resend());
    const pending = screen.getByRole("button", { name: "Sending again…" });
    expect(pending).toBeDisabled();
    await user.click(pending);
    expect(send).toHaveBeenCalledOnce();

    await act(async () => answer.resolve({ kind: "signIn", message: AUTH_MESSAGES.signedOut }));
    expect(onNextStep).toHaveBeenCalledWith({ kind: "signIn", message: AUTH_MESSAGES.signedOut });
  });
});
