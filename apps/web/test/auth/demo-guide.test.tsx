import { DEMO_EMAILS } from "@repo/auth/mock";
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vite-plus/test";

import { EmailDemoNote, SignInDemoNote, TwoFactorDemoNote } from "../../src/features/auth/demo-notes";
import { startDemoGuide } from "../../src/features/auth/infrastructure/demo-guide";

afterEach(cleanup);

describe("the demo guide", () => {
  it("is there only while the gateway is the mock", () => {
    expect(startDemoGuide("live")).toBeUndefined();
    expect(startDemoGuide("mock")?.scenarios.map((scenario) => scenario.email)).toContain(DEMO_EMAILS.twoFactor);
  });

  it("links each email to the page that opens it", () => {
    const demo = startDemoGuide("mock");

    expect(demo?.linkFor("verifyEmail", "a@example.com")).toMatch(/^\/auth\/verify-email\?token=mock\.[\w-]+$/u);
    expect(demo?.linkFor("magicLink", "a@example.com")).toMatch(/^\/auth\/magic-link\?token=mock\.[\w-]+$/u);
    expect(demo?.linkFor("resetPassword", "a@example.com")).toMatch(/^\/auth\/reset-password\?token=mock\.[\w-]+$/u);
  });

  it("leaves every note out once the API is live", () => {
    const { container } = render(
      <>
        <SignInDemoNote demo={undefined} />
        <TwoFactorDemoNote demo={undefined} />
        <EmailDemoNote demo={undefined} purpose="magicLink" email="a@example.com" />
      </>,
    );

    expect(container.innerHTML).toBe("");
  });
});
