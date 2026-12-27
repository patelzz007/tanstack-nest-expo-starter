import { HeadContent, Scripts } from "@tanstack/react-router";
import type { ReactElement, ReactNode } from "react";

/** The HTML document around every page. */
export function RootDocument({ children }: { children: ReactNode }): ReactElement {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      {/* Extensions add attributes to <body> before React loads. This covers its own attributes only. */}
      <body suppressHydrationWarning>
        {children}
        <Scripts />
      </body>
    </html>
  );
}
