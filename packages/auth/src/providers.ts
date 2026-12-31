// The services someone can sign in with, and each one's logo as plain glyph data, so the web kit (<svg>) and the native
// kit (react-native-svg) draw the same marks without either depending on this package: their `SvgGlyph` has this shape.
//
// Google, Microsoft and Facebook keep their brand colours; their paths follow each company's published logo. Apple,
// GitHub and X are single-colour marks, drawn in `currentColor` (black in light themes, white in dark). Their paths are
// Remix Icon 4.9.0 (`RiAppleFill`, `RiGithubFill`, `RiTwitterXFill`, from @remixicon/react, already a dependency of
// @repo/ui). That package declares "Remix Icon License 1.0" but ships no licence text; the text below is from
// https://github.com/Remix-Design/RemixIcon/blob/master/License (v1.0, January 2026, Copyright (c) 2017–2026 Remix
// Design). What allows this use:
//
//   2.3 Distribution as Part of a Larger Work
//       Include the Icons (modified or unmodified) as part of a larger product, provided that:
//       - The Icons are functional or decorative components of the product, and
//       - The Icons are not marketed or sold as the primary value of the product
//
//   4.1 Permitted Use of Brand Icons
//       You may use brand icons solely to represent or link to the corresponding brand, product, or service.
//
// and what it forbids, which this use avoids (each mark only labels a button that signs in with that brand):
//
//   4.2 Prohibited Use of Brand Icons
//       You may NOT:
//       - Use brand icons as your own logo or trademark
//       - Modify brand icons to create a new brand identity
//       - Use brand icons in a way that implies endorsement or affiliation by the brand owner
//       - Use brand icons for purposes unrelated to the represented brand
//
//   4.3 Trademark Responsibility
//       All brand icons are subject to the trademark rights of their respective owners. This License does not grant
//       any trademark rights.
//
// Every mark here is a trademark of its owner. Google's and Apple's button guidelines are reviewed in #37.
import { type AuthProvider, AuthProviderSchema } from "@repo/contracts";

/** The fill of a single-colour mark: the colour of the text around it. */
export const CURRENT_COLOR = "currentColor";

/** One path of a logo, back to front: SVG path data and a fill, a hex colour or `currentColor`. */
export interface ProviderGlyphPath {
  readonly d: string;
  readonly fill: string;
}

/** A logo as data: its SVG view box and its paths. The same shape as `SvgGlyph` in @repo/ui and @repo/ui-native. */
export interface ProviderGlyph {
  readonly viewBox: string;
  readonly paths: readonly ProviderGlyphPath[];
}

/** A provider as its button shows it: always with its name, so nobody has to recognise a logo alone. */
export interface AuthProviderInfo {
  readonly id: AuthProvider;
  readonly label: string;
  readonly glyph: ProviderGlyph;
}

const GOOGLE: ProviderGlyph = {
  viewBox: "0 0 48 48",
  paths: [
    {
      fill: "#EA4335",
      d: "M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z",
    },
    {
      fill: "#4285F4",
      d: "M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z",
    },
    {
      fill: "#FBBC05",
      d: "M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z",
    },
    {
      fill: "#34A853",
      d: "M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z",
    },
  ],
};

/** Remix Icon `RiAppleFill`. */
const APPLE: ProviderGlyph = {
  viewBox: "0 0 24 24",
  paths: [
    {
      fill: CURRENT_COLOR,
      d: "M11.6734 7.22198C10.7974 7.22198 9.44138 6.22598 8.01338 6.26198C6.12938 6.28598 4.40138 7.35397 3.42938 9.04597C1.47338 12.442 2.92538 17.458 4.83338 20.218C5.76938 21.562 6.87338 23.074 8.33738 23.026C9.74138 22.966 10.2694 22.114 11.9734 22.114C13.6654 22.114 14.1454 23.026 15.6334 22.99C17.1454 22.966 18.1054 21.622 19.0294 20.266C20.0974 18.706 20.5414 17.194 20.5654 17.11C20.5294 17.098 17.6254 15.982 17.5894 12.622C17.5654 9.81397 19.8814 8.46998 19.9894 8.40998C18.6694 6.47798 16.6414 6.26198 15.9334 6.21398C14.0854 6.06998 12.5374 7.22198 11.6734 7.22198ZM14.7934 4.38998C15.5734 3.45398 16.0894 2.14598 15.9454 0.849976C14.8294 0.897976 13.4854 1.59398 12.6814 2.52998C11.9614 3.35798 11.3374 4.68998 11.5054 5.96198C12.7414 6.05798 14.0134 5.32598 14.7934 4.38998Z",
    },
  ],
};

const MICROSOFT: ProviderGlyph = {
  viewBox: "0 0 21 21",
  paths: [
    { fill: "#F25022", d: "M1 1h9v9H1z" },
    { fill: "#7FBA00", d: "M11 1h9v9h-9z" },
    { fill: "#00A4EF", d: "M1 11h9v9H1z" },
    { fill: "#FFB900", d: "M11 11h9v9h-9z" },
  ],
};

/** Remix Icon `RiGithubFill`. */
const GITHUB: ProviderGlyph = {
  viewBox: "0 0 24 24",
  paths: [
    {
      fill: CURRENT_COLOR,
      d: "M12.001 2C6.47598 2 2.00098 6.475 2.00098 12C2.00098 16.425 4.86348 20.1625 8.83848 21.4875C9.33848 21.575 9.52598 21.275 9.52598 21.0125C9.52598 20.775 9.51348 19.9875 9.51348 19.15C7.00098 19.6125 6.35098 18.5375 6.15098 17.975C6.03848 17.6875 5.55098 16.8 5.12598 16.5625C4.77598 16.375 4.27598 15.9125 5.11348 15.9C5.90098 15.8875 6.46348 16.625 6.65098 16.925C7.55098 18.4375 8.98848 18.0125 9.56348 17.75C9.65098 17.1 9.91348 16.6625 10.201 16.4125C7.97598 16.1625 5.65098 15.3 5.65098 11.475C5.65098 10.3875 6.03848 9.4875 6.67598 8.7875C6.57598 8.5375 6.22598 7.5125 6.77598 6.1375C6.77598 6.1375 7.61348 5.875 9.52598 7.1625C10.326 6.9375 11.176 6.825 12.026 6.825C12.876 6.825 13.726 6.9375 14.526 7.1625C16.4385 5.8625 17.276 6.1375 17.276 6.1375C17.826 7.5125 17.476 8.5375 17.376 8.7875C18.0135 9.4875 18.401 10.375 18.401 11.475C18.401 15.3125 16.0635 16.1625 13.8385 16.4125C14.201 16.725 14.5135 17.325 14.5135 18.2625C14.5135 19.6 14.501 20.675 14.501 21.0125C14.501 21.275 14.6885 21.5875 15.1885 21.4875C19.259 20.1133 21.9999 16.2963 22.001 12C22.001 6.475 17.526 2 12.001 2Z",
    },
  ],
};

/** The blue disc with the "f" cut out of it, so the button's own background shows through, as in Meta's logo. */
const FACEBOOK: ProviderGlyph = {
  viewBox: "0 0 24 24",
  paths: [
    {
      fill: "#1877F2",
      d: "M24 12.073C24 5.405 18.627 0 12 0S0 5.405 0 12.073C0 18.1 4.388 23.094 10.125 24v-8.437H7.078v-3.49h3.047V9.413c0-3.025 1.792-4.697 4.533-4.697 1.313 0 2.686.236 2.686.236v2.971H15.83c-1.491 0-1.956.93-1.956 1.886v2.264h3.328l-.532 3.49h-2.796V24C19.612 23.094 24 18.1 24 12.073z",
    },
  ],
};

/** Remix Icon `RiTwitterXFill`. */
const X: ProviderGlyph = {
  viewBox: "0 0 24 24",
  paths: [
    {
      fill: CURRENT_COLOR,
      d: "M17.6874 3.0625L12.6907 8.77425L8.37045 3.0625H2.11328L9.58961 12.8387L2.50378 20.9375H5.53795L11.0068 14.6886L15.7863 20.9375H21.8885L14.095 10.6342L20.7198 3.0625H17.6874ZM16.6232 19.1225L5.65436 4.78217H7.45745L18.3034 19.1225H16.6232Z",
    },
  ],
};

const PROVIDER = AuthProviderSchema.enum;

/** The providers in the order of their buttons, two per row: Google and Apple, Microsoft and GitHub, Facebook and X. */
export const AUTH_PROVIDERS: readonly AuthProviderInfo[] = [
  { id: PROVIDER.google, label: "Google", glyph: GOOGLE },
  { id: PROVIDER.apple, label: "Apple", glyph: APPLE },
  { id: PROVIDER.microsoft, label: "Microsoft", glyph: MICROSOFT },
  { id: PROVIDER.github, label: "GitHub", glyph: GITHUB },
  { id: PROVIDER.facebook, label: "Facebook", glyph: FACEBOOK },
  { id: PROVIDER.x, label: "X", glyph: X },
];
