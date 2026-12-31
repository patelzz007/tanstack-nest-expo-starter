import { ThemeToggleButton, type ThemeToggleButtonLabels } from "@repo/ui/components/theme-toggle-button";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRef } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";

import { accessibilityViolations } from "../../../test/axe";

const theme = vi.hoisted((): { resolvedTheme: string | undefined; readonly setTheme: (next: string) => void } => ({
  resolvedTheme: "light",
  setTheme: vi.fn<(next: string) => void>(),
}));

vi.mock("next-themes", () => ({
  useTheme: (): {
    readonly theme: string;
    readonly resolvedTheme: string | undefined;
    readonly setTheme: (next: string) => void;
  } => ({ theme: "system", resolvedTheme: theme.resolvedTheme, setTheme: theme.setTheme }),
}));

const LABELS: ThemeToggleButtonLabels = {
  unresolved: "Change theme",
  switchTo: { light: "Switch to light theme", dark: "Switch to dark theme", nord: "Switch to Nord theme" },
};

/** The calls next-themes received. */
function themeCalls(): readonly (readonly string[])[] {
  return vi.mocked(theme.setTheme).mock.calls;
}

afterEach((): void => {
  vi.mocked(theme.setTheme).mockClear();
  theme.resolvedTheme = "light";
  document.documentElement.className = "";
});

describe("ThemeToggleButton", () => {
  it("shows the sun in the light theme, is named for the dark theme it moves to, and moves there when pressed", async () => {
    const user = userEvent.setup();
    const { container } = render(<ThemeToggleButton labels={LABELS} />);
    const button = screen.getByRole("button", { name: "Switch to dark theme" });

    expect(button).toHaveAttribute("title", "Switch to dark theme");
    expect(button).toHaveAttribute("data-theme", "light");
    expect(container.querySelector("svg")).toHaveClass("lucide-sun", "text-warning");
    expect(container.querySelector("svg")).toHaveAttribute("aria-hidden", "true");

    await user.click(button);

    expect(themeCalls()).toEqual([["dark"]]);
  });

  it("follows the cycle: the moon in dark is named for Nord, the snowflake in Nord for light", async () => {
    const user = userEvent.setup();
    theme.resolvedTheme = "dark";
    const { container, rerender } = render(<ThemeToggleButton labels={LABELS} />);

    expect(screen.getByRole("button", { name: "Switch to Nord theme" })).toBeInTheDocument();
    expect(container.querySelector("svg")).toHaveClass("lucide-moon", "text-info");

    theme.resolvedTheme = "nord";
    rerender(<ThemeToggleButton labels={LABELS} />);

    expect(container.querySelector("svg")).toHaveClass("lucide-snowflake", "text-info");
    await user.keyboard("{Tab}{Enter}");
    expect(screen.getByRole("button", { name: "Switch to light theme" })).toHaveFocus();
    expect(themeCalls()).toEqual([["light"]]);
  });

  it("uses the neutral name and icon while the theme is not known yet", () => {
    theme.resolvedTheme = undefined;
    const { container } = render(<ThemeToggleButton labels={LABELS} />);

    expect(screen.getByRole("button", { name: "Change theme" })).not.toHaveAttribute("data-theme");
    expect(container.querySelector("svg")).toHaveClass("lucide-sun-moon", "text-muted-foreground");
  });

  it("renders the neutral button on the server, then hydrates without a mismatch and shows the theme", async () => {
    const html = renderToString(<ThemeToggleButton labels={LABELS} />);
    expect(html).toContain('aria-label="Change theme"');

    const host = document.createElement("div");
    host.innerHTML = html;
    document.body.append(host);
    const errors = vi.spyOn(console, "error").mockImplementation((): void => undefined);
    try {
      await act(async (): Promise<void> => {
        hydrateRoot(host, <ThemeToggleButton labels={LABELS} />);
        await Promise.resolve();
      });

      expect(errors).not.toHaveBeenCalled();
      expect(host.querySelector("button")).toHaveAttribute("aria-label", "Switch to dark theme");
    } finally {
      errors.mockRestore();
      host.remove();
    }
  });

  it("forwards its ref, and takes another look or class", () => {
    const ref = createRef<HTMLElement>();
    render(<ThemeToggleButton ref={ref} labels={LABELS} variant="outline" className="rounded-full" />);

    expect(ref.current).toBe(screen.getByRole("button"));
    expect(ref.current).toHaveAttribute("data-slot", "theme-toggle-button");
    expect(ref.current).toHaveClass("rounded-full", "size-10");
  });

  it.each(["light", "dark"])("has no serious accessibility problems in the %s theme", async (name) => {
    theme.resolvedTheme = name;
    document.documentElement.className = name;
    const { container } = render(<ThemeToggleButton labels={LABELS} />);

    expect(await accessibilityViolations(container)).toEqual([]);
  });
});
