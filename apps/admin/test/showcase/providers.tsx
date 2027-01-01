import type { ReactElement, ReactNode } from "react";

import { NO_ROWS, ShowcaseApiProvider } from "./fake-showcase-api";

/**
 * The providers the app's root gives every example (a test that reads a toast mounts the viewport itself), with a fake
 * API whose datasets hold no rows: a test that reads rows gives its own answer (`fakeShowcaseApi`). Use as a Testing
 * Library wrapper.
 */
export function UiKitTestProviders({ children }: { readonly children: ReactNode }): ReactElement {
  return <ShowcaseApiProvider answer={NO_ROWS}>{children}</ShowcaseApiProvider>;
}
