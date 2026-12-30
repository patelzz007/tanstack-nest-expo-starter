import type { AuthGateway } from "@repo/auth";
import type { Session } from "@repo/contracts";
import type { ApiClient } from "@repo/query";
import { createRootRouteWithContext, Outlet } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { ErrorPage } from "../components/error-page";
import { NotFound } from "../components/not-found";
import { QueryDevtools } from "../components/query-devtools";
import { RootDocument } from "../components/root-document";
import { readSession } from "../features/auth/application/auth-queries";
import type { DemoGuide } from "../features/auth/application/demo";

import appCss from "../styles.css?url";

/** What every loader can use. */
interface RouterContext {
  readonly client: ApiClient;
  /** The auth adapter of this render or tab. Routes hand it to the auth feature's application layer, never call it. */
  readonly auth: AuthGateway;
  /** What the sign-in pages may say about the demo, while the mock stands in for the API. */
  readonly demo: DemoGuide | undefined;
}

export const Route = createRootRouteWithContext<RouterContext>()({
  // Before every page, on the server and again in the browser, so that each guard below sees who is signed in.
  beforeLoad: async ({ context }): Promise<{ readonly session: Session | null }> => ({
    session: await readSession(context.auth),
  }),
  head: () => ({
    meta: [
      {
        charSet: "utf-8",
      },
      {
        name: "viewport",
        content: "width=device-width, initial-scale=1",
      },
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "icon", type: "image/svg+xml", href: "/favicon.svg" },
      { rel: "icon", sizes: "32x32", href: "/favicon.ico" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
    ],
  }),
  notFoundComponent: NotFound,
  // Any page that throws, this one's `beforeLoad` included: a plain page with a way to try again.
  errorComponent: ErrorPage,
  shellComponent: RootDocument,
  component: Root,
});

/** The page of the current address, with the tools for developing it. */
function Root(): ReactElement {
  return (
    <>
      <Outlet />
      <QueryDevtools />
    </>
  );
}
