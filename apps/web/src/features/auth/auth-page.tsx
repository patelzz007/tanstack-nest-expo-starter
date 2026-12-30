// The frame of every /auth page: the brand panel beside the page on wide screens, and the theme button. Each page
// renders its own heading with `AuthHeading`, then its form.
import { AuthLayout } from "@repo/ui/components/auth-layout";
import { ThemeToggleButton } from "@repo/ui/components/theme-toggle-button";
import { useIsClient } from "@repo/ui/hooks/use-is-client";
import { Link } from "@tanstack/react-router";
import { ArrowLeftIcon } from "lucide-react";
import { type ReactElement, type ReactNode, useCallback, useRef } from "react";

import { BRAND_COPY, BRAND_POINTS, THEME_TOGGLE_LABELS } from "./brand-copy";
import { DemoModeBanner } from "./demo-notes";

/**
 * The layout around the /auth pages. It renders the page's `main`, so a page must not add its own. While the mock
 * stands in for the API, a banner above the page says so.
 */
export function AuthFrame({ children }: { readonly children: ReactNode }): ReactElement {
  return (
    <AuthLayout
      brandName={BRAND_COPY.brandName}
      headline={BRAND_COPY.headline}
      points={BRAND_POINTS}
      footer={BRAND_COPY.footer}
      themeToggle={<ThemeToggleButton labels={THEME_TOGGLE_LABELS} />}
    >
      <DemoModeBanner />
      {children}
    </AuthLayout>
  );
}

export interface AuthHeadingProps {
  /** The page's `h1`, such as "Sign in". */
  readonly title: string;
  /** One line under it that says what the page is for. */
  readonly description: ReactNode;
  /** A decorative icon above the title, for the pages that announce something, such as "Check your email". */
  readonly icon?: ReactNode;
}

/** Whether the focus is in a field, where someone may be typing. */
function isTypingInAField(): boolean {
  return document.querySelector("input:focus, textarea:focus, select:focus, [contenteditable]:focus") !== null;
}

/**
 * The heading of an /auth page: its title and what it is for, centred above the form.
 *
 * The title takes the focus when it appears after a move without a page load, and again whenever it changes in place,
 * as when a form gives way to "Check your email": the element that had the focus is gone, so without this the focus
 * would fall back to the page itself and a screen reader would say nothing. It then reads the new title, and Tab goes
 * on to the next control. On the page the server rendered it waits for the first change: someone may have started
 * typing before the page hydrated. Nor does it take the focus from a field in use.
 */
export function AuthHeading({ title, description, icon }: AuthHeadingProps): ReactElement {
  // The title the server rendered, if this heading hydrated its HTML: that one is left alone. Compared by text, so a
  // ref attached twice, as StrictMode does in development, still leaves it alone.
  const isClient = useIsClient();
  const hydratedTitle = useRef(isClient ? undefined : title);
  // The `h1` is keyed by its title, so each new title is a new element, and this runs for it.
  const focusTitle = useCallback((element: HTMLHeadingElement | null): void => {
    if (element === null || element.textContent === hydratedTitle.current || isTypingInAField()) return;
    element.focus();
  }, []);

  return (
    <header className="flex flex-col items-center gap-2 text-center">
      {icon === undefined ? null : (
        <span aria-hidden="true" className="mb-2 flex [&_svg]:size-10">
          {icon}
        </span>
      )}
      <h1 key={title} ref={focusTitle} tabIndex={-1} className="text-2xl font-medium tracking-tight outline-none">
        {title}
      </h1>
      <p className="text-sm text-muted-foreground">{description}</p>
    </header>
  );
}

export interface AuthFooterLinkProps {
  /** The question before the link, such as "New here?". */
  readonly prompt: string;
  /** The link, such as "Create an account". */
  readonly children: ReactNode;
}

/** The line under a form that leads to the other way in, such as "New here? Create an account". */
export function AuthFooterLink({ prompt, children }: AuthFooterLinkProps): ReactElement {
  return (
    <p className="text-center text-sm text-muted-foreground">
      {prompt} <span className="font-medium text-foreground [&_a]:underline-offset-4 [&_a]:hover:underline">{children}</span>
    </p>
  );
}

/** "Back to sign in", still on the way to the page the visitor came for. */
export function BackToSignIn({ returnTo }: { readonly returnTo: string | undefined }): ReactElement {
  return (
    <Link
      to="/auth/login"
      search={{ returnTo }}
      className="inline-flex items-center justify-center gap-2 self-center text-sm font-medium underline-offset-4 hover:underline"
    >
      <ArrowLeftIcon aria-hidden className="size-4" />
      Back to sign in
    </Link>
  );
}
