import { ProviderLogo, type SvgGlyph } from "@repo/ui/components/provider-logo";
import { render, screen } from "@testing-library/react";
import { createRef } from "react";

import { accessibilityViolations } from "../../../test/axe";

/** Four squares in brand colours, the shape of a multicolour mark. */
const SQUARES: SvgGlyph = {
  viewBox: "0 0 21 21",
  paths: [
    { d: "M1 1h9v9H1z", fill: "#F25022" },
    { d: "M11 1h9v9h-9z", fill: "#7FBA00" },
    { d: "M1 11h9v9H1z", fill: "#00A4EF" },
    { d: "M11 11h9v9h-9z", fill: "#FFB900" },
  ],
};

/** A one-colour mark that follows the text colour. */
const MONO: SvgGlyph = { viewBox: "0 0 24 24", paths: [{ d: "M2 2h20v20H2z", fill: "currentColor" }] };

afterEach((): void => {
  document.documentElement.className = "";
});

describe("ProviderLogo", () => {
  it("draws every path of the glyph in its view box, keeping brand colours and currentColor as given", () => {
    const { container, rerender } = render(<ProviderLogo glyph={SQUARES} />);
    const svg = container.querySelector("svg");

    expect(svg?.getAttribute("viewBox")).toBe("0 0 21 21");
    expect([...container.querySelectorAll("path")].map((path) => [path.getAttribute("d"), path.getAttribute("fill")])).toEqual(
      SQUARES.paths.map((path) => [path.d, path.fill]),
    );

    rerender(<ProviderLogo glyph={MONO} />);

    expect(container.querySelector("path")?.getAttribute("fill")).toBe("currentColor");
  });

  it("is decorative without a label, and an image named by its label with one", () => {
    const { container, rerender } = render(<ProviderLogo glyph={MONO} />);
    const svg = container.querySelector("svg");

    expect(svg).toHaveAttribute("aria-hidden", "true");
    expect(screen.queryByRole("img")).toBeNull();

    rerender(<ProviderLogo glyph={MONO} label="GitHub" />);

    expect(screen.getByRole("img", { name: "GitHub" })).toBe(svg);
    expect(svg).not.toHaveAttribute("aria-hidden");
  });

  it("sizes itself like the text by default, takes a class to change it, and forwards its ref", () => {
    const ref = createRef<SVGSVGElement>();
    const { container, rerender } = render(<ProviderLogo ref={ref} glyph={MONO} />);

    expect(ref.current).toBe(container.querySelector("svg"));
    expect(ref.current).toHaveClass("size-4.5");

    rerender(<ProviderLogo ref={ref} glyph={MONO} className="size-6" />);

    expect(ref.current).toHaveClass("size-6");
    expect(ref.current).not.toHaveClass("size-4.5");
  });

  it.each(["light", "dark"])("has no serious accessibility problems in the %s theme", async (theme) => {
    document.documentElement.className = theme;
    const { container } = render(
      <div>
        <ProviderLogo glyph={SQUARES} label="Microsoft" />
        <button type="button">
          <ProviderLogo glyph={MONO} />
          GitHub
        </button>
      </div>,
    );

    expect(await accessibilityViolations(container)).toEqual([]);
  });
});
