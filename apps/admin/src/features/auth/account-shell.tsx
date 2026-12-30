// The frame of the admin account pages: the way back to the admin app, the two pages, the theme button and signing out,
// above the page.
import type { Session } from "@repo/contracts";
import { Button } from "@repo/ui/components/button";
import { ThemeToggleButton } from "@repo/ui/components/theme-toggle-button";
import { Link } from "@tanstack/react-router";
import { ArrowLeftIcon, LogOutIcon } from "lucide-react";
import type { ReactElement, ReactNode } from "react";

import { useSignOut } from "./application/auth-commands";
import { THEME_TOGGLE_LABELS } from "./auth-shell";
import { DemoModeBanner } from "./demo-notes";
import { useAuthNavigator } from "./use-auth-navigator";

/** How a link to one of the account pages looks; the page shown is marked, for sight and for screen readers. */
const TAB_CLASS =
  "rounded-md px-3 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground aria-[current=page]:bg-muted aria-[current=page]:text-foreground";

/** "Sign out", which goes to the sign-in page, saying so; a failure stays here and says why. */
function SignOutButton(): ReactElement {
  const { signOut, isPending, error } = useSignOut(undefined, useAuthNavigator());

  return (
    <>
      <Button variant="ghost" size="sm" loading={isPending} onClick={(): void => void signOut()}>
        <LogOutIcon aria-hidden />
        Sign out
      </Button>
      {error === undefined ? null : (
        <p role="alert" className="basis-full text-end text-sm text-destructive">
          {error}
        </p>
      )}
    </>
  );
}

/** The account pages' frame, for the admin `account`, around the page; with the demo banner while the mock signs in. */
export function AccountShell({ account, children }: { readonly account: Session; readonly children: ReactNode }): ReactElement {
  return (
    <div className="min-h-svh bg-background text-foreground">
      <header className="border-b border-border">
        <div className="mx-auto flex w-full max-w-3xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3 sm:px-6">
          <Link to="/" className="inline-flex items-center gap-2 text-sm font-medium underline-offset-4 hover:underline">
            <ArrowLeftIcon aria-hidden className="size-4" />
            Admin
          </Link>
          <div className="flex flex-wrap items-center justify-end gap-1">
            <span className="me-2 hidden truncate text-sm text-muted-foreground sm:inline">{account.user.email}</span>
            <ThemeToggleButton labels={THEME_TOGGLE_LABELS} />
            <SignOutButton />
          </div>
        </div>
        <nav aria-label="Account" className="mx-auto flex w-full max-w-3xl gap-1 px-4 pb-2 sm:px-6">
          <Link to="/account" activeOptions={{ exact: true }} className={TAB_CLASS}>
            Profile
          </Link>
          <Link to="/account/security" className={TAB_CLASS}>
            Security
          </Link>
        </nav>
      </header>
      <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8">
        <DemoModeBanner />
        {children}
      </main>
    </div>
  );
}

/** The page's title and what it is for, above its sections. */
export function AccountHeading({ title, description }: { readonly title: string; readonly description: string }): ReactElement {
  return (
    <header className="flex flex-col gap-1">
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      <p className="text-sm text-muted-foreground">{description}</p>
    </header>
  );
}
