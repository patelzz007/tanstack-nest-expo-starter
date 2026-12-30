// The frame of the admin app's sign-in pages: the shared auth layout, with the admin app's own brand panel copy.
import { PROJECT_DISPLAY_NAME } from "@repo/tokens/project-identity";
import { AuthLayout, type AuthLayoutPoint } from "@repo/ui/components/auth-layout";
import { ThemeToggleButton, type ThemeToggleButtonLabels } from "@repo/ui/components/theme-toggle-button";
import { useIsClient } from "@repo/ui/hooks/use-is-client";
import { Link } from "@tanstack/react-router";
import { ArrowLeftIcon, KeyRoundIcon, ShieldCheckIcon, ZapIcon } from "lucide-react";
import { type ReactElement, type ReactNode, useEffect, useRef } from "react";

import { DemoModeBanner } from "./demo-notes";

/** What the brand panel says about the admin app: who gets in, and how. */
const ADMIN_POINTS: readonly AuthLayoutPoint[] = [
  {
    icon: <ShieldCheckIcon />,
    tone: "success",
    title: "Invitation only",
    description: "Admins are invited, never self-registered.",
  },
  { icon: <KeyRoundIcon />, tone: "warning", title: "Two-factor", description: "Add a second step to your sign-in." },
  { icon: <ZapIcon />, tone: "info", title: "One workspace", description: "Components, content and settings together." },
];

/** The theme toggle's names: each says which theme a press moves to. */
export const THEME_TOGGLE_LABELS: ThemeToggleButtonLabels = {
  unresolved: "Change the theme",
  switchTo: { light: "Switch to the light theme", dark: "Switch to the dark theme", nord: "Switch to the Nord theme" },
};

/** Wraps every admin sign-in page; while the mock stands in for the API, a banner above the page says so. */
export function AdminAuthLayout({ children }: { readonly children: ReactNode }): ReactElement {
  return (
    <AuthLayout
      brandName={PROJECT_DISPLAY_NAME}
      headline="Run your product from one place."
      points={ADMIN_POINTS}
      // No year: a fixed one goes stale, and one read from the clock can differ between the server and the browser.
      footer={`© ${PROJECT_DISPLAY_NAME}`}
      themeToggle={<ThemeToggleButton labels={THEME_TOGGLE_LABELS} />}
    >
      <DemoModeBanner />
      {children}
    </AuthLayout>
  );
}

export interface AuthHeadingProps {
  /** The page's `h1`, such as "Sign in to admin". */
  readonly title: string;
  /** One line under the title, saying what the page is for. */
  readonly description: ReactNode;
  /** A decorative icon above the title, for the pages of a step such as "Two-factor authentication". */
  readonly icon?: ReactNode;
}

/** Whether the focus is in a field, where someone may be typing. */
function isTypingInAField(): boolean {
  return document.querySelector("input:focus, textarea:focus, select:focus, [contenteditable]:focus") !== null;
}

/**
 * The page's one `h1`, centred over its form, with the line that explains it.
 *
 * The title takes the focus when it appears after a move without a page load: the element that had the focus is gone,
 * so without this the focus would fall back to the page itself. A screen reader then reads the new title, and Tab goes
 * on to the form's first field. On the page the server rendered it does not, since someone may have started typing
 * before the page hydrated; nor does it take the focus from a field in use.
 */
export function AuthHeading(props: AuthHeadingProps): ReactElement {
  // Keyed by its title, a page that moves to another state in place, such as "Check your email", mounts a new heading,
  // which takes the focus as a new page would.
  return <StateHeading key={props.title} {...props} />;
}

/** One state's heading. It takes the focus as it mounts, unless it hydrates the server's page or a field is in use. */
function StateHeading({ title, description, icon }: AuthHeadingProps): ReactElement {
  const titleRef = useRef<HTMLHeadingElement>(null);
  // False on the render that hydrates the server's HTML, true when the heading first renders in the browser.
  const isClient = useIsClient();
  const openedInBrowser = useRef(isClient);
  useEffect((): void => {
    if (openedInBrowser.current && !isTypingInAField()) titleRef.current?.focus();
  }, []);

  return (
    <header className="flex flex-col items-center gap-2 text-center">
      {icon === undefined ? null : (
        <span aria-hidden="true" className="mb-2 flex [&_svg]:size-10">
          {icon}
        </span>
      )}
      <h1 ref={titleRef} tabIndex={-1} className="text-2xl font-medium tracking-tight outline-none">
        {title}
      </h1>
      <p className="text-sm text-muted-foreground">{description}</p>
    </header>
  );
}

/** The way back from a step of signing in to its first page, keeping the page to return to. */
export function BackToSignIn({ returnTo }: { readonly returnTo: string | undefined }): ReactElement {
  return (
    <Link
      to="/auth/login"
      search={{ returnTo }}
      className="inline-flex items-center justify-center gap-2 self-center text-sm font-medium text-link underline-offset-4 hover:underline"
    >
      <ArrowLeftIcon aria-hidden="true" className="size-4" />
      Back to sign in
    </Link>
  );
}
