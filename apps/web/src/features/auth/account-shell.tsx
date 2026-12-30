// The frame of the account pages: the way home, the two pages, the theme button and signing out, above the page.
import type { Session } from "@repo/contracts";
import { Button } from "@repo/ui/components/button";
import { ThemeToggleButton } from "@repo/ui/components/theme-toggle-button";
import { toastMessage } from "@repo/ui/components/toast";
import { Link } from "@tanstack/react-router";
import { ArrowLeftIcon, LogOutIcon } from "lucide-react";
import { type ReactElement, type ReactNode, useState } from "react";

import { useAccountCommands } from "./application/account-commands";
import { THEME_TOGGLE_LABELS } from "./brand-copy";
import { DemoModeBanner } from "./demo-notes";
import { useAccountNavigator } from "./use-account-navigator";

/** How a link to one of the account pages looks; the page shown is marked, for sight and for screen readers. */
const TAB_CLASS =
  "rounded-md px-3 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground aria-[current=page]:bg-muted aria-[current=page]:text-foreground";

/** "Sign out", which leaves for the sign-in page, saying so; a failure stays here, in a toast. */
function SignOutButton(): ReactElement {
  const { signOut } = useAccountCommands();
  const navigator = useAccountNavigator();
  const [pending, setPending] = useState(false);

  /** Signs out; the button is disabled meanwhile, and signing out twice would do no harm. */
  async function run(): Promise<void> {
    setPending(true);
    const result = await signOut();
    setPending(false);
    if (result.kind === "error") toastMessage.error({ title: result.message });
    else navigator.signIn(result.message);
  }

  return (
    <Button variant="ghost" size="sm" disabled={pending} onClick={() => void run()}>
      <LogOutIcon aria-hidden />
      {pending ? "Signing out…" : "Sign out"}
    </Button>
  );
}

/** The account pages' frame, for `account`, around the page; with the demo banner while the mock signs in. */
export function AccountShell({ account, children }: { readonly account: Session; readonly children: ReactNode }): ReactElement {
  return (
    <div className="min-h-svh bg-background text-foreground">
      <header className="border-b border-border">
        <div className="mx-auto flex w-full max-w-3xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3 sm:px-6">
          <Link to="/" className="inline-flex items-center gap-2 text-sm font-medium underline-offset-4 hover:underline">
            <ArrowLeftIcon aria-hidden className="size-4" />
            Home
          </Link>
          <div className="flex items-center gap-1">
            <span className="mr-2 hidden truncate text-sm text-muted-foreground sm:inline">{account.user.email}</span>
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
