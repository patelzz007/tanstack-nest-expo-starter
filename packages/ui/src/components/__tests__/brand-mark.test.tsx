import { BRAND_MARK_FACETS, BRAND_MARK_VIEW_BOX } from "@repo/tokens";
import { BrandMark, type BrandMarkSize, type BrandMarkVariant } from "@repo/ui/components/brand-mark";
import { render, screen } from "@testing-library/react";
import { createRef } from "react";

import { accessibilityViolations } from "../../../test/axe";

afterEach((): void => {
  document.documentElement.className = "";
});

describe("BrandMark", () => {
  it("draws the three facets of the token mark, each at its own strength, in the text colour", () => {
    const { container } = render(<BrandMark />);
    const svg = container.querySelector("svg");
    const paths = [...container.querySelectorAll("path")];

    expect(svg?.getAttribute("viewBox")).toBe(BRAND_MARK_VIEW_BOX);
    expect(svg?.getAttribute("fill")).toBe("currentColor");
    expect(paths.map((path) => [path.getAttribute("d"), path.getAttribute("fill-opacity")])).toEqual(
      BRAND_MARK_FACETS.map((facet) => [facet.path, String(facet.opacity)]),
    );
  });

  it("is decorative without a label, and an image named by its label with one", () => {
    const { container, rerender } = render(<BrandMark />);
    const root = container.querySelector('[data-slot="brand-mark"]');

    expect(root).toHaveAttribute("aria-hidden", "true");
    expect(root).not.toHaveAttribute("role");
    expect(screen.queryByRole("img")).toBeNull();

    rerender(<BrandMark label="Acme" />);

    expect(screen.getByRole("img", { name: "Acme" })).toBe(root);
    expect(root).not.toHaveAttribute("aria-hidden");
  });

  it("fills its box as a glyph, and sits on the brand gradient as a tile with a smaller cube", () => {
    const { container, rerender } = render(<BrandMark className="size-120" />);
    const root = container.querySelector('[data-slot="brand-mark"]');

    expect(root).toHaveAttribute("data-variant", "glyph");
    expect(root).toHaveAttribute("data-size", "md");
    expect(root?.className).toContain("size-120");
    expect(container.querySelector("svg")).toHaveClass("size-full");

    rerender(<BrandMark variant="tile" size="lg" />);

    expect(root).toHaveAttribute("data-variant", "tile");
    expect(root).toHaveClass("bg-linear-to-br", "from-auth-brand-from", "to-auth-brand-to", "size-14", "rounded-2xl");
    expect(container.querySelector("svg")).toHaveClass("size-8");
  });

  const SIZES: readonly (readonly [BrandMarkVariant, BrandMarkSize, string])[] = [
    ["glyph", "sm", "size-4"],
    ["glyph", "lg", "size-8"],
    ["tile", "sm", "size-8"],
    ["tile", "md", "size-11"],
  ];

  it.each(SIZES)("sizes a %s at %s with %s", (variant, size, expected) => {
    const { container } = render(<BrandMark variant={variant} size={size} />);

    expect(container.querySelector('[data-slot="brand-mark"]')).toHaveClass(expected);
  });

  it("forwards its ref and passes other attributes through", () => {
    const ref = createRef<HTMLSpanElement>();
    render(<BrandMark ref={ref} data-testid="mark" title="Mark" />);

    expect(ref.current).toBe(screen.getByTestId("mark"));
    expect(ref.current).toHaveAttribute("title", "Mark");
  });

  it.each(["light", "dark"])("has no serious accessibility problems in the %s theme, named or not", async (theme) => {
    document.documentElement.className = theme;
    const { container } = render(
      <div>
        <BrandMark variant="tile" label="Acme" />
        <BrandMark />
      </div>,
    );

    expect(await accessibilityViolations(container)).toEqual([]);
  });
});
