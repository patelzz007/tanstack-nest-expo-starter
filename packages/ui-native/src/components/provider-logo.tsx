// A sign-in provider's logo (Google, GitHub, …), drawn with react-native-svg
// from plain glyph data: a view box and its paths, each filled with a brand
// colour or `currentColor`. The data lives with the providers (@repo/auth), so
// the web and the phone draw the same marks; this kit only knows its shape,
// `SvgGlyph` (the same shape as the web kit's), and depends on no auth package.
//
// Colours: a hex fill is the brand's own colour and stays as it is in every
// theme (Google's four colours, Facebook's blue). A `currentColor` fill (Apple,
// GitHub, X) takes the theme's text colour: the paths sit inside an `Svg` whose
// `color` Uniwind sets from `accent-foreground`, so they are near-black in light
// themes and white in dark, with no colour value here (the mechanism of
// `QrCode` and `Icon`).
//
// Decorative by default, since the provider's name is written beside it. Give
// `label` when it stands alone, and it becomes one image with that name.

import { cva, type VariantProps } from "class-variance-authority";
import * as React from "react";
import { View, type ViewInstance, type ViewProps } from "react-native";
import Svg, { Path } from "react-native-svg";
import { withUniwind } from "uniwind";

import { cn } from "../lib/cn";

/** react-native-svg's `Svg` with Uniwind's `colorClassName`: the token sets the `color` a `currentColor` path reads. */
const ThemedSvg = withUniwind(Svg);

/** One path of a glyph: its SVG path data and its fill, a hex colour or `currentColor` (the theme's text colour). */
export interface SvgGlyphPath {
  readonly d: string;
  readonly fill: string;
}

/** A logo as data: the SVG view box and the paths drawn in it, back to front. */
export interface SvgGlyph {
  readonly viewBox: string;
  readonly paths: readonly SvgGlyphPath[];
}

/** The logo's box: the same side as `PROVIDER_LOGO_SIZES`, so layout matches the drawing. */
export const providerLogoVariants = cva("shrink-0 items-center justify-center", {
  variants: {
    /** `md` sits beside a button's label (the size of a button's glyph); `sm` in a dense row; `lg` on its own. */
    size: { sm: "size-4", md: "size-4.5", lg: "size-6" },
  },
  defaultVariants: { size: "md" },
});

export type ProviderLogoSize = NonNullable<VariantProps<typeof providerLogoVariants>["size"]>;

/** Side of the drawn logo per size, in points. */
export const PROVIDER_LOGO_SIZES: Readonly<Record<ProviderLogoSize, number>> = { sm: 16, md: 18, lg: 24 };

export interface ProviderLogoProps {
  /** The logo to draw. */
  readonly glyph: SvgGlyph;
  readonly size?: ProviderLogoSize | undefined;
  /** The accessible name ("Google"), when no text beside it names the provider. Left out, the logo is decorative. */
  readonly label?: string | undefined;
  /** Extra classes for the logo's box, merged last (layout: `mr-1`). */
  readonly className?: string | undefined;
  readonly testID?: string | undefined;
}

/** The accessibility props of a logo with a name (one image) and of a decorative one (hidden with what it holds). */
function accessibilityOf(label: string | undefined): ViewProps {
  return label === undefined
    ? { accessibilityElementsHidden: true, importantForAccessibility: "no-hide-descendants" }
    : { accessible: true, accessibilityRole: "image", accessibilityLabel: label };
}

export const ProviderLogo = React.memo(
  React.forwardRef<ViewInstance, ProviderLogoProps>(function ProviderLogo(
    { glyph, size = "md", label, className, testID },
    ref,
  ): React.JSX.Element {
    const side = PROVIDER_LOGO_SIZES[size];
    return (
      <View ref={ref} testID={testID} className={cn(providerLogoVariants({ size }), className)} {...accessibilityOf(label)}>
        <ThemedSvg width={side} height={side} viewBox={glyph.viewBox} colorClassName="accent-foreground">
          {glyph.paths.map((path: SvgGlyphPath): React.JSX.Element => (
            <Path key={`${path.fill} ${path.d}`} d={path.d} fill={path.fill} />
          ))}
        </ThemedSvg>
      </View>
    );
  }),
);
