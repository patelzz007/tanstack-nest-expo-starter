// The frame of every /auth page: the brand panel beside the page on wide screens, and the theme button. Each page
// renders its own heading with `AuthHeading`, then its form.
import { AuthLayout } from "@repo/ui/components/auth-layout";
import { ThemeToggleButton } from "@repo/ui/components/theme-toggle-button";
import { Link } from "@tanstack/react-router";
import { ArrowLeftIcon } from "lucide-react";
import { type ReactElement, type ReactNode, useEffect, useRef } from "react";

import { BRAND_COPY, BRAND_POINTS, THEME_TOGGLE_LABELS } from "./brand-copy";

/** The layout around the /auth pages. It renders the page's `main`, so a page must not add its own. */
export function AuthFrame({ children }: { readonly children: ReactNode }): ReactElement {
  return (
    <AuthLayout
      brandName={BRAND_COPY.brandName}
      headline={BRAND_COPY.headline}
      points={BRAND_POINTS}
      footer={BRAND_COPY.footer}
      themeToggle={<ThemeToggleButton labels={THEME_TOGGLE_LABELS} />}
    >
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
  /** Moves focus to the title on arrival, for a page that replaces the form that was just sent, so a screen reader reads it. */
  readonly focusOnMount?: boolean;
}

/** The heading of an /auth page: its title and what it is for, centred above the form. */
export function AuthHeading({ title, description, icon, focusOnMount = false }: AuthHeadingProps): ReactElement {
  const titleRef = useRef<HTMLHeadingElement>(null);
  useEffect((): void => {
    if (focusOnMount) titleRef.current?.focus();
  }, [focusOnMount]);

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
