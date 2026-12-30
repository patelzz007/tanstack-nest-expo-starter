// The frame of every /auth page: the brand panel beside the page on wide screens, and the theme button. Each page
// renders its own heading with `AuthHeading`, then its form.
import { AuthLayout } from "@repo/ui/components/auth-layout";
import { ThemeToggleButton } from "@repo/ui/components/theme-toggle-button";
import type { ReactElement, ReactNode } from "react";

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
}

/** The heading of an /auth page: its title and what it is for, centred above the form. */
export function AuthHeading({ title, description, icon }: AuthHeadingProps): ReactElement {
  return (
    <header className="flex flex-col items-center gap-2 text-center">
      {icon === undefined ? null : (
        <span aria-hidden="true" className="mb-2 flex [&_svg]:size-10">
          {icon}
        </span>
      )}
      <h1 className="text-2xl font-medium tracking-tight">{title}</h1>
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
