// A sign-in provider's logo (Google, GitHub, …), drawn from plain glyph data: a view box and its paths, each filled with a
// brand colour or `currentColor`. The data lives with the providers (@repo/auth) so the web and the phone draw the same
// marks; this kit only knows its shape, `SvgGlyph`, and so depends on no auth package.
import { cn } from "cn";
import * as React from "react";

/** One path of a glyph: its SVG path data and its fill, a hex colour or `currentColor` (black in light themes, white in dark). */
export interface SvgGlyphPath {
  readonly d: string;
  readonly fill: string;
}

/** A logo as data: the SVG view box and the paths drawn in it, back to front. */
export interface SvgGlyph {
  readonly viewBox: string;
  readonly paths: readonly SvgGlyphPath[];
}

export interface ProviderLogoProps extends Omit<React.ComponentProps<"svg">, "children" | "viewBox"> {
  /** The logo to draw. */
  readonly glyph: SvgGlyph;
  /**
   * The logo's accessible name, such as "Google", when no text beside it names the provider. Without one the logo is
   * decorative and hidden from assistive technology.
   */
  readonly label?: string;
}

/** Draws a provider's logo from its glyph data at the size of the text around it (`size-4.5` unless a class says otherwise). */
export const ProviderLogo = React.forwardRef<SVGSVGElement, ProviderLogoProps>(function ProviderLogo(
  { glyph, label, className, ...props },
  ref,
): React.JSX.Element {
  const named = label !== undefined;
  return (
    <svg
      ref={ref}
      data-slot="provider-logo"
      viewBox={glyph.viewBox}
      role={named ? "img" : undefined}
      aria-label={label}
      aria-hidden={named ? undefined : true}
      focusable="false"
      className={cn("size-4.5 shrink-0", className)}
      {...props}
    >
      {glyph.paths.map((path: SvgGlyphPath): React.JSX.Element => (
        <path key={path.d} d={path.d} fill={path.fill} />
      ))}
    </svg>
  );
});
