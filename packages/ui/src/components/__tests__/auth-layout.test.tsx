import { AuthLayout, type AuthLayoutPoint } from "@repo/ui/components/auth-layout";
import { render, type RenderResult, screen, within } from "@testing-library/react";
import { createRef } from "react";

import { accessibilityViolations } from "../../../test/axe";

const POINTS: readonly AuthLayoutPoint[] = [
  { icon: <svg data-testid="shield" />, tone: "success", title: "Secure by default", description: "Passkeys and two-factor." },
  { icon: <svg data-testid="zap" />, tone: "warning", title: "No password needed", description: "Sign in with a link." },
  { icon: <svg data-testid="phone" />, tone: "info", title: "Every device", description: "Web, admin and mobile." },
];

afterEach((): void => {
  document.documentElement.className = "";
});

/** The layout as a sign-in screen renders it, with a form and a theme toggle. */
function renderLayout(): RenderResult {
  return render(
    <AuthLayout
      brandName="Acme"
      headline="One account, everywhere you work."
      points={POINTS}
      footer="© 2026 Acme"
      themeToggle={<button type="button">Switch to dark theme</button>}
    >
      <h1>Sign in</h1>
      <form aria-label="Sign in">
        <label htmlFor="email">Email</label>
        <input id="email" type="email" />
      </form>
    </AuthLayout>,
  );
}

describe("AuthLayout", () => {
  it("puts the form in the page's main landmark and the brand content in the panel beside it", () => {
    renderLayout();
    const main = screen.getByRole("main");
    const panel = screen.getByRole("complementary");

    expect(within(main).getByRole("heading", { name: "Sign in" })).toBeInTheDocument();
    expect(within(main).getByRole("form", { name: "Sign in" })).toBeInTheDocument();
    expect(within(panel).getByText("Acme")).toBeInTheDocument();
    expect(within(panel).getByText("One account, everywhere you work.")).toBeInTheDocument();
    expect(within(panel).getByText("© 2026 Acme")).toBeInTheDocument();
  });

  it("lists each point with its title and line, and colours its decorative icon by tone", () => {
    renderLayout();
    const items = within(screen.getByRole("list")).getAllByRole("listitem");

    expect(items.map((item) => item.textContent)).toEqual([
      "Secure by defaultPasskeys and two-factor.",
      "No password neededSign in with a link.",
      "Every deviceWeb, admin and mobile.",
    ]);
    const icons = document.querySelectorAll('[data-slot="auth-layout-point-icon"]');
    expect([...icons].map((icon) => icon.getAttribute("aria-hidden"))).toEqual(["true", "true", "true"]);
    expect(screen.getByTestId("shield").parentElement).toHaveClass("text-success");
    expect(screen.getByTestId("zap").parentElement).toHaveClass("text-warning");
    expect(screen.getByTestId("phone").parentElement).toHaveClass("text-info");
  });

  it("shows the panel from the lg breakpoint only, and the named brand tile in its place below it", () => {
    renderLayout();

    expect(screen.getByRole("complementary")).toHaveClass("hidden", "lg:flex");
    // It stretches with its grid row, so beside a long form it runs the page's full height rather than one screen's.
    expect(screen.getByRole("complementary").className).not.toMatch(/sticky|h-svh|h-screen/u);
    const tile = within(screen.getByRole("main")).getByRole("img", { name: "Acme" });
    expect(tile).toHaveClass("lg:hidden");
    // The panel's own marks are decorative: the name is written beside them.
    expect(within(screen.getByRole("complementary")).queryByRole("img")).toBeNull();
  });

  it("places the theme toggle on the form side, and leaves its corner empty without one", () => {
    const { rerender } = renderLayout();

    expect(within(screen.getByRole("main")).getByRole("button", { name: "Switch to dark theme" })).toBeInTheDocument();

    rerender(
      <AuthLayout brandName="Acme" headline="Headline" points={POINTS}>
        <h1>Sign in</h1>
      </AuthLayout>,
    );

    expect(screen.queryByRole("button")).toBeNull();
    expect(document.querySelector('[data-slot="auth-layout-theme-toggle"]')).toBeNull();
  });

  it("keeps the headline centred with an empty row when there is no footer", () => {
    render(
      <AuthLayout brandName="Acme" headline="Headline" points={POINTS}>
        <h1>Sign in</h1>
      </AuthLayout>,
    );
    const panel = screen.getByRole("complementary");

    expect(panel.lastElementChild).toHaveAttribute("aria-hidden", "true");
    expect(panel.lastElementChild).toBeEmptyDOMElement();
  });

  it("forwards its ref to the root and merges its class names", () => {
    const ref = createRef<HTMLDivElement>();
    render(
      <AuthLayout ref={ref} className="extra" brandName="Acme" headline="Headline" points={[]}>
        <h1>Sign in</h1>
      </AuthLayout>,
    );

    expect(ref.current).toHaveAttribute("data-slot", "auth-layout");
    expect(ref.current).toHaveClass("grid", "min-h-svh", "extra");
  });

  it.each(["light", "dark"])("has no serious accessibility problems in the %s theme", async (theme) => {
    document.documentElement.className = theme;
    const { container } = renderLayout();

    expect(await accessibilityViolations(container)).toEqual([]);
  });
});
