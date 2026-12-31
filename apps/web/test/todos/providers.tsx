import { type ApiClient, ApiProvider } from "@repo/query";
import type { ReactNode } from "react";

/** Makes the providers that an app puts around its pages. */
export function providersOf(client: ApiClient): (props: { children: ReactNode }) => ReactNode {
  return ({ children }) => <ApiProvider client={client}>{children}</ApiProvider>;
}
