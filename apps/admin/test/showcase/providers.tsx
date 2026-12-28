import { TooltipProvider } from "@repo/ui/components/tooltip";
import type { ReactElement, ReactNode } from "react";

/** The providers the app's root gives every example (a test that reads a toast mounts the viewport itself). Use as a Testing Library wrapper. */
export function UiKitTestProviders({ children }: { readonly children: ReactNode }): ReactElement {
  return <TooltipProvider>{children}</TooltipProvider>;
}
