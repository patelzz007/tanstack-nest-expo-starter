import { ThemeProvider } from "@repo/ui/components/theme-provider";
import { Toaster } from "@repo/ui/components/toast";
import { HeadContent, Scripts } from "@tanstack/react-router";
import type { ReactElement, ReactNode } from "react";

/**
 * The HTML document around every page. The theme follows the system until the visitor picks one; its script sets the
 * theme's class on `<html>` before React loads, so the page never flashes the wrong theme.
 */
export function RootDocument({ children }: { children: ReactNode }): ReactElement {
  return (
    // The theme's script changes the class of <html> before hydration. This covers its own attributes only.
    <html lang="en" suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      {/* Extensions add attributes to <body> before React loads. This covers its own attributes only. */}
      <body suppressHydrationWarning>
        <ThemeProvider defaultTheme="system">
          {children}
          <Toaster />
        </ThemeProvider>
        <Scripts />
      </body>
    </html>
  );
}
