import { ThemeProvider } from "@repo/ui/components/theme-provider";
import { Toaster as KitToaster } from "@repo/ui/components/toast";
import { TooltipProvider } from "@repo/ui/components/tooltip";
import { HeadContent, Scripts } from "@tanstack/react-router";
import type { ReactElement, ReactNode } from "react";
import { Toaster } from "sonner";

/**
 * The HTML document around every page. The theme follows the system until the person picks one, and next-themes puts it
 * on `<html>` before React loads, so `<html>` may differ from the server's on purpose.
 */
export function RootDocument({ children }: { children: ReactNode }): ReactElement {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      {/* Extensions add attributes to <body> before React loads. This covers its own attributes only. */}
      {/* `admin-app` applies the admin panel's own theme layer from the design tokens. */}
      <body className="admin-app" suppressHydrationWarning>
        <ThemeProvider>
          <TooltipProvider>{children}</TooltipProvider>
          <Toaster />
          <KitToaster />
        </ThemeProvider>
        <Scripts />
      </body>
    </html>
  );
}
