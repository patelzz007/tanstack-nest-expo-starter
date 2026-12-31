import { render, screen } from "@testing-library/react-native";
import * as React from "react";
import { processColor, type ViewInstance } from "react-native";

import { PROVIDER_LOGO_SIZES, ProviderLogo, providerLogoVariants, type SvgGlyph } from "../provider-logo";

/** A two-colour brand mark: one path in the brand's own colour, one in the theme's text colour. */
const GLYPH: SvgGlyph = {
  viewBox: "0 0 24 24",
  paths: [
    { d: "M0 0h12v12H0z", fill: "#1877F2" },
    { d: "M12 12h12v12H12z", fill: "currentColor" },
  ],
};

/** The logo's box, hidden ones included (a decorative logo hides itself). */
function logo(): ReturnType<typeof screen.getByTestId> {
  return screen.getByTestId("logo", { includeHiddenElements: true });
}

/** react-native-svg's view: the one element inside the box that has a width. */
function drawing(): ReturnType<typeof screen.getByTestId> {
  const [svg] = logo().queryAll((instance): boolean => instance.props.width !== undefined);
  if (svg === undefined) {
    throw new Error("The logo has no drawing");
  }
  return svg;
}

/** The drawn paths, by their path data. */
function pathsByData(): Map<string, ReturnType<typeof screen.getByTestId>> {
  const paths = logo().queryAll((instance): boolean => instance.props.d !== undefined);
  return new Map(paths.map((path): [string, ReturnType<typeof screen.getByTestId>] => [String(path.props.d), path]));
}

describe("ProviderLogo", () => {
  it("is decorative by default: hidden from screen readers, as the provider's name is written beside it", async () => {
    await render(<ProviderLogo glyph={GLYPH} testID="logo" />);

    expect(screen.queryByTestId("logo")).toBeNull();
    expect(logo()).toBeOnTheScreen();
    expect(screen.queryByRole("image")).toBeNull();
  });

  it("is one image named by the caller when it stands alone", async () => {
    await render(<ProviderLogo glyph={GLYPH} label="Facebook" testID="logo" />);

    expect(screen.getByRole("image", { name: "Facebook" })).toBeOnTheScreen();
  });

  it("draws every path of the glyph, back to front, in the glyph's view box", async () => {
    await render(<ProviderLogo glyph={GLYPH} testID="logo" />);

    expect([...pathsByData().keys()]).toStrictEqual(GLYPH.paths.map((path) => path.d));
    // react-native-svg splits `viewBox` into its parts on the native view.
    const [box] = logo().queryAll((instance): boolean => instance.props.vbWidth !== undefined);
    expect(box).toHaveProp("vbWidth", 24);
    expect(box).toHaveProp("vbHeight", 24);
  });

  it("keeps a brand colour as it is and gives currentColor the theme's text colour", async () => {
    await render(<ProviderLogo glyph={GLYPH} testID="logo" />);

    const paths = pathsByData();
    // react-native-svg hands a colour to the native view as a solid brush, and `currentColor` as the view's own colour.
    expect(paths.get("M0 0h12v12H0z")).toHaveProp("fill", { type: 0, payload: processColor("#1877F2") });
    expect(paths.get("M12 12h12v12H12z")).toHaveProp("fill", { type: 2 });
    // Uniwind (a pass-through under Jest) turns this token utility into that colour on a device.
    expect(drawing()).toHaveProp("colorClassName", "accent-foreground");
  });

  it.each([
    ["sm", "size-4"],
    ["md", "size-4.5"],
    ["lg", "size-6"],
  ] satisfies [React.ComponentProps<typeof ProviderLogo>["size"], string][])(
    "draws at the %s size in a %s box",
    async (size, box) => {
      await render(<ProviderLogo glyph={GLYPH} size={size} testID="logo" />);

      expect(logo()).toHaveProp("className", expect.stringContaining(box));
      expect(drawing()).toHaveProp("width", PROVIDER_LOGO_SIZES[size]);
      expect(drawing()).toHaveProp("height", PROVIDER_LOGO_SIZES[size]);
    },
  );

  it("sits beside a button's label at the button glyph's size by default", async () => {
    await render(<ProviderLogo glyph={GLYPH} testID="logo" />);

    expect(drawing()).toHaveProp("width", 18);
    expect(providerLogoVariants()).toContain("size-4.5");
  });

  it("merges the caller's className last and forwards its ref to the box", async () => {
    const ref = React.createRef<ViewInstance>();
    await render(<ProviderLogo ref={ref} glyph={GLYPH} className="mr-1 size-5" testID="logo" />);

    const className = String(logo().props.className);
    expect(className).toContain("mr-1");
    expect(className).toContain("size-5");
    expect(className).not.toContain("size-4.5");
    expect(ref.current).not.toBeNull();
  });
});
