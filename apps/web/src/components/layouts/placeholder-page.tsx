import { Link } from "@tanstack/react-router";
import type { ReactElement, ReactNode } from "react";

export interface PlaceholderPageProps {
  /** The page's `h1`, such as "Terms of use". */
  readonly title: string;
  readonly children: ReactNode;
}

/** A plain page of text, for the terms and the privacy policy until the real ones are written. */
export function PlaceholderPage({ title, children }: PlaceholderPageProps): ReactElement {
  return (
    <main className="mx-auto flex min-h-svh w-full max-w-2xl flex-col gap-6 p-4 sm:p-6">
      <Link to="/" className="self-start text-sm text-muted-foreground underline underline-offset-4">
        Home
      </Link>
      <h1 className="text-2xl font-semibold">{title}</h1>
      <div className="flex flex-col gap-4 text-sm leading-relaxed text-muted-foreground">{children}</div>
    </main>
  );
}
