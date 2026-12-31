import { Toaster as KitToaster } from "@repo/ui/components/toast";
import { TooltipProvider } from "@repo/ui/components/tooltip";
import { HeadContent, Scripts } from "@tanstack/react-router";
import type { ReactElement, ReactNode } from "react";
import { Toaster } from "sonner";

/** The HTML document around every page. */
export function RootDocument({ children }: { children: ReactNode }): ReactElement {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      {/* Extensions add attributes to <body> before React loads. This covers its own attributes only. */}
      {/* `admin-app` applies the admin panel's own theme layer from the design tokens. */}
      <body className="admin-app" suppressHydrationWarning>
        <TooltipProvider>{children}</TooltipProvider>
        <Toaster />
        <KitToaster />
        <Scripts />
      </body>
    </html>
  );
}
