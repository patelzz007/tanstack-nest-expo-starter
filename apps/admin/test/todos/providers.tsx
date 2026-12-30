import { type AdminClient, AdminApiProvider } from "@repo/query/admin";
import { QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

/** Makes the providers that an app puts around its pages. */
export function providersOf(client: AdminClient): (props: { children: ReactNode }) => ReactNode {
  return ({ children }) => (
    <AdminApiProvider client={client}>
      <QueryClientProvider client={client.queryClient}>{children}</QueryClientProvider>
    </AdminApiProvider>
  );
}
