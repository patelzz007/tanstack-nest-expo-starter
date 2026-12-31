// The product's mark (the web kit's `BrandMark`): the isometric cube from
// @repo/tokens (`BRAND_MARK_FACETS`), drawn with react-native-svg in one colour
// at the three facet strengths, so the phone, the web and the favicons can never
// drift apart.
//
// Two looks. `tile` is the auth header's app tile: a rounded square on the
// `auth-brand-from` surface with the mark in `auth-panel-foreground`, made for
// the always-dark brand panel. `glyph` is the bare mark in the theme's
// foreground, for an ordinary surface. `live` adds the panel's breathing dot
// (`PulseDot`) on the tile's corner; like every `PulseDot` it is decorative.
//
// Colours: the facets are `currentColor` paths inside an `Svg` whose `color`
// comes from Uniwind (`colorClassName`, an `accent-*` token utility), the same
// mechanism as `QrCode` and `Icon`: no colour value lives here.
//
// Decorative by default, because the product's name is written beside it. Give
// `label` when the mark stands alone, and it becomes one image with that name.

import { BRAND_MARK_FACETS, BRAND_MARK_VIEW_BOX, type BrandMarkFacet } from "@repo/tokens";
import { cva, type VariantProps } from "class-variance-authority";
import * as React from "react";
import { View, type ViewInstance, type ViewProps } from "react-native";
import Svg, { Path } from "react-native-svg";
import { withUniwind } from "uniwind";

import { cn } from "../lib/cn";
import { PulseDot } from "./pulse-dot";

/** react-native-svg's `Svg` with Uniwind's `colorClassName`: the token sets the `color` the facets' `currentColor` reads. */
const ThemedSvg = withUniwind(Svg);

export const brandMarkVariants = cva("shrink-0 items-center justify-center", {
  variants: {
    /** `tile`: the app tile on the dark brand panel. `glyph`: the bare mark on an ordinary surface. */
    variant: {
      tile: "border border-auth-panel-foreground/15 bg-auth-brand-from",
      glyph: "",
    },
    size: { sm: "", md: "", lg: "" },
  },
  compoundVariants: [
    { variant: "tile", size: "sm", className: "size-10 rounded-xl" },
    { variant: "tile", size: "md", className: "size-12 rounded-xl" },
    { variant: "tile", size: "lg", className: "size-16 rounded-2xl" },
    { variant: "glyph", size: "sm", className: "size-6" },
    { variant: "glyph", size: "md", className: "size-8" },
    { variant: "glyph", size: "lg", className: "size-10" },
  ],
  defaultVariants: { variant: "glyph", size: "md" },
});

type BrandMarkVariantProps = VariantProps<typeof brandMarkVariants>;
export type BrandMarkVariant = NonNullable<BrandMarkVariantProps["variant"]>;
export type BrandMarkSize = NonNullable<BrandMarkVariantProps["size"]>;

/**
 * Side of the drawn mark per look and size, in points. On a tile the mark takes a little over half the tile (34 pt on
 * the 64 pt tile, as in the auth mockups); bare, it fills its box.
 */
export const BRAND_MARK_SIZES: Readonly<Record<BrandMarkVariant, Readonly<Record<BrandMarkSize, number>>>> = {
  tile: { sm: 22, md: 26, lg: 34 },
  glyph: { sm: 24, md: 32, lg: 40 },
};

/** The mark's colour per look: white on the dark tile, the theme's text colour bare. */
const MARK_COLOR: Readonly<Record<BrandMarkVariant, string>> = {
  tile: "accent-auth-panel-foreground",
  glyph: "accent-foreground",
};

export interface BrandMarkProps {
  readonly variant?: BrandMarkVariant | undefined;
  readonly size?: BrandMarkSize | undefined;
  /** The breathing dot on the tile's corner (the auth header's). Decorative: nothing is announced. Tile only. */
  readonly live?: boolean | undefined;
  /** The accessible name, when the mark stands alone ("TanStack Nest Expo"). Left out, the mark is decorative. */
  readonly label?: string | undefined;
  /** Extra classes for the mark's box, merged last (layout: `mb-2`). */
  readonly className?: string | undefined;
  readonly testID?: string | undefined;
}

/** The accessibility props of a mark with a name (one image) and of a decorative one (hidden with what it holds). */
function accessibilityOf(label: string | undefined): ViewProps {
  return label === undefined
    ? { accessibilityElementsHidden: true, importantForAccessibility: "no-hide-descendants" }
    : { accessible: true, accessibilityRole: "image", accessibilityLabel: label };
}

export const BrandMark = React.memo(
  React.forwardRef<ViewInstance, BrandMarkProps>(function BrandMark(
    { variant = "glyph", size = "md", live = false, label, className, testID },
    ref,
  ): React.JSX.Element {
    const side = BRAND_MARK_SIZES[variant][size];
    return (
      <View ref={ref} testID={testID} className={cn(brandMarkVariants({ variant, size }), className)} {...accessibilityOf(label)}>
        <ThemedSvg width={side} height={side} viewBox={BRAND_MARK_VIEW_BOX} colorClassName={MARK_COLOR[variant]}>
          {BRAND_MARK_FACETS.map((facet: BrandMarkFacet): React.JSX.Element => (
            <Path key={facet.name} d={facet.path} fill="currentColor" fillOpacity={facet.opacity} />
          ))}
        </ThemedSvg>
        {live && variant === "tile" ? (
          <PulseDot
            size="lg"
            className="absolute -top-1.5 -right-1.5 border-2 border-auth-panel"
            testID={testID === undefined ? undefined : `${testID}-live`}
          />
        ) : null}
      </View>
    );
  }),
);
