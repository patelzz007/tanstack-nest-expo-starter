// The frame of every sign-in screen: on wide screens a dark brand panel (the mark and name, a headline, three points and
// a footer line) beside the form; on narrow ones the form alone, under the brand tile. It owns no copy and no auth logic:
// the app passes every string, the points' icons and its theme toggle, and renders its form as the children.
//
// The panel's soft glows and gradient are an owner-approved exception to the "no gradients, no glow" rule, for the auth
// brand panel only (#26; rules/project-profile.md, "Explicit exceptions"). Nothing in them moves.
import { BrandMark } from "@repo/ui/components/brand-mark";
import { cn } from "cn";
import * as React from "react";
import { z } from "zod";

/** The colour of a point's icon: a semantic tone, so each theme keeps it readable on the panel. */
export const AuthLayoutToneSchema = z.enum(["success", "warning", "info"]);
export type AuthLayoutTone = z.output<typeof AuthLayoutToneSchema>;

const TONE_CLASSES: Readonly<Record<AuthLayoutTone, string>> = {
  success: "text-success",
  warning: "text-warning",
  info: "text-info",
};

/** One point the brand panel makes: an icon in a tone, a short title and one line under it. */
export interface AuthLayoutPoint {
  /** A decorative icon, such as a lucide icon; the layout sizes and colours it. */
  readonly icon: React.ReactNode;
  readonly tone: AuthLayoutTone;
  /** The point itself, such as "Secure by default". Also its key, so each point needs its own. */
  readonly title: string;
  readonly description: string;
}

export interface AuthLayoutProps extends Omit<React.ComponentProps<"div">, "children"> {
  /** The product's name, beside the mark on the panel and as the mark's name on narrow screens. */
  readonly brandName: string;
  /** The panel's headline, such as "One account, everywhere you work." */
  readonly headline: string;
  /** What the panel lists under the headline; the screens show three. */
  readonly points: readonly AuthLayoutPoint[];
  /** The line at the foot of the panel, such as the copyright. */
  readonly footer?: React.ReactNode;
  /** The theme control, placed in the top corner of the form side on every screen width. */
  readonly themeToggle?: React.ReactNode;
  /** The form, with its heading. It is the page's main content. */
  readonly children: React.ReactNode;
}

/** The brand panel's backdrop: two soft glows and the mark, very faint, behind the content. */
function PanelBackdrop(): React.JSX.Element {
  return (
    <>
      <div aria-hidden="true" className="absolute -top-32 -left-24 size-136 rounded-full bg-auth-brand-from/30 blur-3xl" />
      <div aria-hidden="true" className="absolute -right-32 -bottom-40 size-120 rounded-full bg-info/15 blur-3xl" />
      <BrandMark className="absolute top-1/2 -right-24 size-120 -translate-y-1/2 opacity-5" />
    </>
  );
}

/**
 * The sign-in screens' layout: the brand panel beside the form from the `lg` breakpoint, the form alone below it. Renders
 * the page's `main` landmark around `children`, and the panel as an `aside`.
 */
export const AuthLayout = React.forwardRef<HTMLDivElement, AuthLayoutProps>(function AuthLayout(
  { brandName, headline, points, footer, themeToggle, children, className, ...props },
  ref,
): React.JSX.Element {
  return (
    <div
      ref={ref}
      data-slot="auth-layout"
      className={cn("grid min-h-svh bg-background text-foreground lg:grid-cols-2", className)}
      {...props}
    >
      <aside
        data-slot="auth-layout-panel"
        className="relative hidden flex-col justify-between gap-12 overflow-hidden bg-auth-panel p-12 text-auth-panel-foreground lg:sticky lg:top-0 lg:flex lg:h-svh"
      >
        <PanelBackdrop />
        <div className="relative flex items-center gap-3">
          <BrandMark variant="tile" />
          <span className="font-medium">{brandName}</span>
        </div>
        <div className="relative flex max-w-md flex-col gap-10">
          <p className="text-4xl leading-tight font-medium tracking-tight">{headline}</p>
          <ul className="flex flex-col gap-6">
            {points.map((point: AuthLayoutPoint): React.JSX.Element => (
              <li key={point.title} className="flex gap-4">
                <span
                  aria-hidden="true"
                  data-slot="auth-layout-point-icon"
                  className={cn("mt-0.5 flex shrink-0 [&_svg]:size-5", TONE_CLASSES[point.tone])}
                >
                  {point.icon}
                </span>
                <span className="flex flex-col gap-1 text-sm">
                  <span className="font-medium">{point.title}</span>
                  <span className="text-auth-panel-muted">{point.description}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
        {/* Without a footer an empty row keeps the headline in the middle of the panel. */}
        {footer === undefined ? <div aria-hidden="true" /> : <p className="relative text-sm text-auth-panel-muted">{footer}</p>}
      </aside>
      <main data-slot="auth-layout-main" className="relative flex flex-col items-center justify-center px-5 pt-32 pb-16 lg:pt-16">
        <BrandMark variant="tile" label={brandName} className="absolute top-5 left-5 lg:hidden" />
        {themeToggle === undefined ? null : (
          <div data-slot="auth-layout-theme-toggle" className="absolute top-5 right-5">
            {themeToggle}
          </div>
        )}
        <div className="flex w-full max-w-sm flex-col gap-6">{children}</div>
      </main>
    </div>
  );
});
