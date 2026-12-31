import { ProviderButtons, type ProviderButtonItem } from "@repo/ui/components/provider-buttons";
import type { SvgGlyph } from "@repo/ui/components/provider-logo";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { accessibilityViolations } from "../../../test/axe";

type Provider = "google" | "apple" | "github";

const BRAND: SvgGlyph = { viewBox: "0 0 24 24", paths: [{ d: "M0 0h24v24H0z", fill: "#4285F4" }] };
const MONO: SvgGlyph = { viewBox: "0 0 24 24", paths: [{ d: "M2 2h20v20H2z", fill: "currentColor" }] };

const PROVIDERS: readonly ProviderButtonItem<Provider>[] = [
  { id: "google", label: "Google", glyph: BRAND },
  { id: "apple", label: "Apple", glyph: MONO },
  { id: "github", label: "GitHub", glyph: MONO },
];

const selected = vi.fn<(id: Provider) => void>();

beforeEach((): void => {
  selected.mockClear();
});

afterEach((): void => {
  document.documentElement.className = "";
});

describe("ProviderButtons", () => {
  it("groups one button per provider under the divider's text, each named by the provider's written name", () => {
    render(<ProviderButtons label="Or continue with" providers={PROVIDERS} onSelect={selected} />);
    const group = screen.getByRole("group", { name: "Or continue with" });

    expect(
      within(group)
        .getAllByRole("button")
        .map((button) => button.textContent),
    ).toEqual(["Google", "Apple", "GitHub"]);
    expect(within(group).getByText("Or continue with")).toBeVisible();
  });

  it("lays the buttons out two per row, letting a lone last one take the whole row", () => {
    render(<ProviderButtons label="Or continue with" providers={PROVIDERS} onSelect={selected} />);
    const list = screen.getByRole("list");

    expect(list).toHaveClass("grid", "grid-cols-2");
    expect(
      within(list)
        .getAllByRole("listitem")
        .every((item) => item.classList.contains("last:odd:col-span-2")),
    ).toBe(true);
  });

  it("draws each logo as decoration beside the name, in its brand colour or the text colour", () => {
    const { container } = render(<ProviderButtons label="Or continue with" providers={PROVIDERS} onSelect={selected} />);
    const logos = [...container.querySelectorAll('[data-slot="provider-logo"]')];

    expect(logos.map((logo) => logo.getAttribute("aria-hidden"))).toEqual(["true", "true", "true"]);
    expect(logos.map((logo) => logo.querySelector("path")?.getAttribute("fill"))).toEqual([
      "#4285F4",
      "currentColor",
      "currentColor",
    ]);
  });

  it("calls onSelect with the provider's id, by pointer and by keyboard", async () => {
    const user = userEvent.setup();
    render(<ProviderButtons label="Or continue with" providers={PROVIDERS} onSelect={selected} />);

    await user.click(screen.getByRole("button", { name: "Apple" }));
    await user.tab();
    await user.keyboard("{Enter}");

    expect(selected.mock.calls).toEqual([["apple"], ["github"]]);
  });

  it("shows a spinner on the provider under way, in place of its logo, and holds the others", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <ProviderButtons label="Or continue with" providers={PROVIDERS} onSelect={selected} pendingId="google" />,
    );
    const google = screen.getByRole("button", { name: "Google" });

    expect(google).toHaveAttribute("data-loading");
    expect(google).toBeDisabled();
    expect(google.querySelector('[data-slot="provider-logo"]')).toBeNull();
    expect(screen.getByRole("button", { name: "Apple" })).toBeDisabled();
    expect(container.querySelectorAll('[data-slot="provider-logo"]')).toHaveLength(2);

    await user.click(screen.getByRole("button", { name: "Apple" }));
    expect(selected).not.toHaveBeenCalled();
  });

  it("turns every button off while disabled", () => {
    render(<ProviderButtons label="Or continue with" providers={PROVIDERS} onSelect={selected} disabled />);

    expect(screen.getAllByRole("button").every((button) => button.hasAttribute("disabled"))).toBe(true);
    expect(screen.getAllByRole("button").some((button) => button.hasAttribute("data-loading"))).toBe(false);
  });

  it("passes its class and other attributes to the group", () => {
    render(
      <ProviderButtons label="Or continue with" providers={[]} onSelect={selected} className="mt-4" data-testid="providers" />,
    );

    expect(screen.getByTestId("providers")).toHaveClass("flex", "mt-4");
    expect(screen.queryAllByRole("button")).toEqual([]);
  });

  it.each(["light", "dark"])("has no serious accessibility problems in the %s theme", async (theme) => {
    document.documentElement.className = theme;
    const { container } = render(
      <ProviderButtons label="Or continue with" providers={PROVIDERS} onSelect={selected} pendingId="github" />,
    );

    expect(await accessibilityViolations(container)).toEqual([]);
  });
});
