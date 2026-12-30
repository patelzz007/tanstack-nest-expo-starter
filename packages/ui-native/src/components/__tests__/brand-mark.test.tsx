import { BRAND_MARK_FACETS } from "@repo/tokens";
import { render, screen } from "@testing-library/react-native";
import * as React from "react";
import { View, type ViewInstance } from "react-native";

import { BRAND_MARK_SIZES, BrandMark, brandMarkVariants } from "../brand-mark";

/** Every element in the mark's box, hidden ones included (a decorative mark hides itself). */
function mark(): ReturnType<typeof screen.getByTestId> {
  return screen.getByTestId("mark", { includeHiddenElements: true });
}

/** react-native-svg's view: the one element inside the box that has a width. */
function drawing(): ReturnType<typeof screen.getByTestId> {
  const [svg] = mark().queryAll((instance): boolean => instance.props.width !== undefined);
  if (svg === undefined) {
    throw new Error("The brand mark has no drawing");
  }
  return svg;
}

describe("BrandMark", () => {
  it("is decorative by default: hidden from screen readers, as the name is written beside it", async () => {
    await render(<BrandMark testID="mark" />);

    expect(screen.queryByTestId("mark")).toBeNull();
    expect(mark()).toBeOnTheScreen();
    expect(screen.queryByRole("image")).toBeNull();
  });

  it("is one image named by the caller when it stands alone", async () => {
    await render(<BrandMark label="TanStack Nest Expo" testID="mark" />);

    expect(screen.getByRole("image", { name: "TanStack Nest Expo" })).toBeOnTheScreen();
  });

  it("draws the token package's three facets in currentColor, each at its own strength", async () => {
    await render(<BrandMark testID="mark" />);

    const paths = mark().queryAll((instance): boolean => instance.props.d !== undefined);
    const drawn = new Map(paths.map((path): [string, number] => [String(path.props.d), Number(path.props.fillOpacity)]));
    expect(drawn).toStrictEqual(new Map(BRAND_MARK_FACETS.map((facet): [string, number] => [facet.path, facet.opacity])));
    // react-native-svg hands `fill="currentColor"` to the native view as its currentColor brush.
    for (const path of paths) {
      expect(path).toHaveProp("fill", { type: 2 });
    }
  });

  it("is the auth panel's tile: the brand surface with a white mark", async () => {
    await render(<BrandMark variant="tile" size="lg" testID="mark" />);

    expect(mark()).toHaveProp("className", expect.stringContaining("bg-auth-brand-from"));
    expect(mark()).toHaveProp("className", expect.stringContaining("size-16"));
    expect(drawing()).toHaveProp("width", BRAND_MARK_SIZES.tile.lg);
    expect(drawing()).toHaveProp("height", BRAND_MARK_SIZES.tile.lg);
    // Uniwind (a pass-through under Jest) turns this token utility into the mark's colour on a device.
    expect(drawing()).toHaveProp("colorClassName", "accent-auth-panel-foreground");
  });

  it("is the bare mark in the theme's text colour at the middle size by default", async () => {
    await render(<BrandMark testID="mark" />);

    expect(mark()).not.toHaveProp("className", expect.stringContaining("bg-auth-brand-from"));
    expect(drawing()).toHaveProp("width", BRAND_MARK_SIZES.glyph.md);
    expect(drawing()).toHaveProp("colorClassName", "accent-foreground");
  });

  it.each([
    ["tile", "sm", "size-10"],
    ["tile", "md", "size-12"],
    ["tile", "lg", "size-16"],
    ["glyph", "sm", "size-6"],
    ["glyph", "md", "size-8"],
    ["glyph", "lg", "size-10"],
  ] satisfies [React.ComponentProps<typeof BrandMark>["variant"], React.ComponentProps<typeof BrandMark>["size"], string][])(
    "sizes a %s at %s with %s",
    (variant, size, box) => {
      expect(brandMarkVariants({ variant, size })).toContain(box);
    },
  );

  it("keeps the drawn mark inside its tile, and fills its box when bare", () => {
    expect(BRAND_MARK_SIZES.tile).toStrictEqual({ sm: 22, md: 26, lg: 34 });
    expect(BRAND_MARK_SIZES.glyph).toStrictEqual({ sm: 24, md: 32, lg: 40 });
  });

  it("adds the decorative live dot to the tile's corner, ringed in the panel colour", async () => {
    await render(<BrandMark variant="tile" live testID="mark" />);

    const dot = screen.getByTestId("mark-live", { includeHiddenElements: true });
    expect(dot).toHaveProp("className", expect.stringContaining("bg-success"));
    expect(dot).toHaveProp("className", expect.stringContaining("border-auth-panel"));
    expect(screen.queryByTestId("mark-live")).toBeNull();
  });

  it("draws the live dot without a test ID when the mark has none", async () => {
    await render(
      <View testID="header">
        <BrandMark variant="tile" live />
      </View>,
    );

    const dots = screen
      .getByTestId("header", { includeHiddenElements: true })
      .queryAll((instance): boolean => String(instance.props.className).includes("border-auth-panel"));
    expect(dots.length).toBeGreaterThan(0);
    expect(dots.every((dot): boolean => dot.props.testID === undefined)).toBe(true);
  });

  it("never puts the live dot on a bare glyph, and leaves it off unless asked", async () => {
    await render(<BrandMark live testID="mark" />);
    expect(screen.queryByTestId("mark-live", { includeHiddenElements: true })).toBeNull();

    await render(<BrandMark variant="tile" testID="mark" />);
    expect(screen.queryByTestId("mark-live", { includeHiddenElements: true })).toBeNull();
  });

  it("merges the caller's className last and forwards its ref to the box", async () => {
    const ref = React.createRef<ViewInstance>();
    await render(<BrandMark ref={ref} className="mb-2 size-12" testID="mark" />);

    const className = String(mark().props.className);
    expect(className).toContain("mb-2");
    expect(className).toContain("size-12");
    expect(className).not.toContain("size-8");
    expect(ref.current).not.toBeNull();
  });
});
