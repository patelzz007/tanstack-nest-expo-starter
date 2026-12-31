// The product's mark, drawn from the one source every platform reads (`BRAND_MARK_FACETS` in @repo/tokens), so the web
// mark can never drift from the favicon or the phone's. `glyph` is the bare cube in the text colour; `tile` puts it on the
// brand's rounded gradient square, as the auth screens show it. That gradient is an owner-approved exception to the
// "no gradients" rule, for the auth brand panel only (rules/project-profile.md, "Explicit exceptions").
import { BRAND_MARK_FACETS, BRAND_MARK_VIEW_BOX, type BrandMarkFacet } from "@repo/tokens";
import { cva } from "class-variance-authority";
import { cn } from "cn";
import * as React from "react";
import { z } from "zod";

/** `glyph`: the bare mark in the current text colour. `tile`: the mark on the brand's rounded square. */
export const BrandMarkVariantSchema = z.enum(["glyph", "tile"]);
export type BrandMarkVariant = z.output<typeof BrandMarkVariantSchema>;

/** The mark's size, which also sets the tile's corner radius. */
export const BrandMarkSizeSchema = z.enum(["sm", "md", "lg"]);
export type BrandMarkSize = z.output<typeof BrandMarkSizeSchema>;

export const brandMarkVariants = cva("inline-flex shrink-0 items-center justify-center", {
  variants: {
    /** `glyph` draws in `currentColor`; `tile` draws white on the brand gradient. */
    variant: {
      glyph: "",
      tile: "bg-linear-to-br from-auth-brand-from to-auth-brand-to text-auth-panel-foreground",
    },
    /** `sm`, `md` (the auth screens' size) or `lg`. */
    size: { sm: "", md: "", lg: "" },
  },
  compoundVariants: [
    { variant: "glyph", size: "sm", className: "size-4" },
    { variant: "glyph", size: "md", className: "size-6" },
    { variant: "glyph", size: "lg", className: "size-8" },
    { variant: "tile", size: "sm", className: "size-8 rounded-lg" },
    { variant: "tile", size: "md", className: "size-11 rounded-xl" },
    { variant: "tile", size: "lg", className: "size-14 rounded-2xl" },
  ],
  defaultVariants: { variant: "glyph", size: "md" },
});

/** The cube inside a tile: a little over half the tile, as in the app icon. A glyph fills its box. */
const TILE_GLYPH_SIZE: Readonly<Record<BrandMarkSize, string>> = { sm: "size-4.5", md: "size-6", lg: "size-8" };

export interface BrandMarkProps extends Omit<React.ComponentProps<"span">, "children"> {
  /** `glyph` (the default) or `tile`. */
  readonly variant?: BrandMarkVariant;
  /** `sm`, `md` (the default) or `lg`. */
  readonly size?: BrandMarkSize;
  /**
   * The mark's accessible name, such as the product's name, when nothing next to it says it. Without one the mark is
   * decorative and hidden from assistive technology.
   */
  readonly label?: string;
}

/** The product's cube mark, bare or on the brand tile. Decorative unless it is given a `label`. */
export const BrandMark = React.forwardRef<HTMLSpanElement, BrandMarkProps>(function BrandMark(
  { variant = "glyph", size = "md", label, className, ...props },
  ref,
): React.JSX.Element {
  const named = label !== undefined;
  return (
    <span
      ref={ref}
      data-slot="brand-mark"
      data-variant={variant}
      data-size={size}
      role={named ? "img" : undefined}
      aria-label={label}
      aria-hidden={named ? undefined : true}
      className={cn(brandMarkVariants({ variant, size }), className)}
      {...props}
    >
      <svg
        viewBox={BRAND_MARK_VIEW_BOX}
        fill="currentColor"
        aria-hidden="true"
        focusable="false"
        className={variant === "tile" ? TILE_GLYPH_SIZE[size] : "size-full"}
      >
        {BRAND_MARK_FACETS.map((facet: BrandMarkFacet): React.JSX.Element => (
          <path key={facet.name} d={facet.path} fillOpacity={facet.opacity} />
        ))}
      </svg>
    </span>
  );
});
