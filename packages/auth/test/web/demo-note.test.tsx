/** @vitest-environment jsdom */
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vite-plus/test";

import { DEMO_PASSWORD, DEMO_SCENARIOS } from "../../src/mock/index";
import { DemoNote } from "../../src/web/demo-note";
import { accessibilityViolations } from "../axe";

describe("DemoNote", () => {
  it("is one closed line until opened, then lists the password and every scenario, and passes axe", async () => {
    const { container } = render(<DemoNote scenarios={DEMO_SCENARIOS} password={DEMO_PASSWORD} />);
    const note = container.querySelector("details");
    expect(note).not.toHaveAttribute("open");

    await userEvent.setup().click(screen.getByText("Demo mode"));

    expect(note).toHaveAttribute("open");
    expect(screen.getByText(DEMO_PASSWORD)).toBeVisible();
    const list = screen.getByRole("list", { name: "Try these addresses:" });
    expect(within(list).getAllByRole("listitem")).toHaveLength(DEMO_SCENARIOS.length);
    for (const { email, result } of DEMO_SCENARIOS) {
      expect(within(list).getByText(email)).toBeInTheDocument();
      expect(within(list).getByText(result)).toBeInTheDocument();
    }
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("offers the link an email would have held, as a plain link, and passes axe", async () => {
    const { container } = render(<DemoNote linkHref="/auth/verify-email?token=mock.abc" defaultOpen />);

    expect(container.querySelector("details")).toHaveAttribute("open");
    expect(screen.getByText(/No email is sent in the demo\./u)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open the link" })).toHaveAttribute("href", "/auth/verify-email?token=mock.abc");
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
    expect(screen.queryByText(/password/u)).not.toBeInTheDocument();
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("takes other words", () => {
    render(<DemoNote password="pw" defaultOpen copy={{ title: "Sample data", password: (pw) => <>Password: {pw}</> }} />);

    expect(screen.getByText("Sample data")).toBeInTheDocument();
    expect(screen.getByText("Password:")).toBeInTheDocument();
  });
});
