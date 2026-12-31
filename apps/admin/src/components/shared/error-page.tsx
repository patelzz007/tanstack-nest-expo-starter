import { Button, buttonVariants } from "@repo/ui/components/button";
import { Link, useRouter } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { errorPageTitle } from "../../lib/pages";

/**
 * Shown when a page cannot be loaded, such as when the sign-in service does not answer. It says so plainly and leaves
 * the error's own message out, which is for developers and may say more than a visitor should read. "Try again" loads
 * the page again without leaving it; the home page is the way out.
 */
export function ErrorPage(): ReactElement {
  const router = useRouter();

  return (
    <main className="mx-auto flex min-h-svh w-full max-w-md flex-col justify-center gap-4 p-6">
      <title>{errorPageTitle()}</title>
      <h1 className="text-2xl font-semibold tracking-tight">This page could not be loaded</h1>
      <p className="text-muted-foreground">Something went wrong on our side, or the connection dropped. Try again in a moment.</p>
      <div className="flex flex-wrap gap-3">
        <Button onClick={(): void => void router.invalidate()}>Try again</Button>
        <Link to="/" className={buttonVariants({ variant: "outline" })}>
          Go to the home page
        </Link>
      </div>
    </main>
  );
}
