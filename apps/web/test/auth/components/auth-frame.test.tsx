import { PROJECT_DISPLAY_NAME } from "@repo/tokens/project-identity";
import { ThemeProvider } from "@repo/ui/components/theme-provider";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MailCheckIcon } from "lucide-react";
import { afterEach, describe, expect, it } from "vite-plus/test";

import { accessibilityViolations } from "../../../../../packages/ui/test/axe";
import { AuthFrame, AuthHeading } from "../../../src/features/auth/components/auth-frame";

afterEach(() => {
  cleanup();
  document.documentElement.className = "";
  localStorage.clear();
});

/** An /auth page in its frame, under the app's theme provider. */
function renderPage(): void {
  render(
    <ThemeProvider defaultTheme="light">
      <AuthFrame>
        <AuthHeading title="Check your email" description="We sent you a link." icon={<MailCheckIcon />} />
      </AuthFrame>
    </ThemeProvider>,
  );
}

describe("the frame of the auth pages", () => {
  it("names the product and makes its points beside the page", () => {
    renderPage();
    const panel = screen.getByRole("complementary");

    expect(within(panel).getByText("One account, everywhere you work.")).toBeDefined();
    expect(
      within(panel)
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual([
      "Secure by defaultPasskeys and two-factor authentication.",
      "No password neededSign in with a link or a provider you use.",
      "Every deviceOne account for web, admin and mobile.",
    ]);
    // No year, which would go stale.
    expect(within(panel).getByText(`© ${PROJECT_DISPLAY_NAME}`)).toBeDefined();
    expect(within(screen.getByRole("main")).getByRole("heading", { level: 1, name: "Check your email" })).toBeDefined();
  });

  it("moves to the next theme from a button that says which one", async () => {
    renderPage();

    fireEvent.click(await screen.findByRole("button", { name: "Switch to the dark theme" }));

    expect(await screen.findByRole("button", { name: "Switch to the Nord theme" })).toBeDefined();
    expect(document.documentElement.classList.contains("dark")).toBe(true);
  });

  it("has no serious accessibility problem", async () => {
    renderPage();
    await screen.findByRole("button", { name: "Switch to the dark theme" });

    expect(await accessibilityViolations(document.body)).toEqual([]);
  });
});

describe("the heading of an auth page", () => {
  it("shows an icon only when given one, hidden from screen readers", () => {
    const { container, rerender } = render(<AuthHeading title="Sign in" description="Welcome back." />);
    expect(container.querySelector("svg")).toBeNull();

    rerender(<AuthHeading title="Sign in" description="Welcome back." icon={<MailCheckIcon />} />);
    expect(container.querySelector("[aria-hidden] svg")).not.toBeNull();
  });
});
