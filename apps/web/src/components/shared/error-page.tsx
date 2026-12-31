import { Button, buttonVariants } from "@repo/ui/components/button";
import { Link, useRouter } from "@tanstack/react-router";
import type { ReactElement } from "react";

/**
 * Shown in place of any page that failed to load, such as when the sign-in service cannot be reached. It says what
 * happened in plain words and never the error's own message, which is for the logs, not the visitor. "Try again" loads
 * the page again without a full reload; the home page is the way out.
 */
export function ErrorPage(): ReactElement {
  const router = useRouter();

  return (
    <main className="container mx-auto flex flex-col items-start gap-4 p-4 pt-16">
      <title>Something went wrong</title>
      <meta name="robots" content="noindex" />
      <h1 className="text-2xl font-semibold">Something went wrong</h1>
      <p className="text-muted-foreground">This page could not be loaded. It is usually brief: try again in a moment.</p>
      <div className="flex flex-wrap gap-2">
        <Button
          onClick={(): void => {
            void router.invalidate();
          }}
        >
          Try again
        </Button>
        <Link to="/" className={buttonVariants({ variant: "outline" })}>
          Go to the home page
        </Link>
      </div>
    </main>
  );
}
