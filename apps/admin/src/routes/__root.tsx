import type { AuthGateway } from "@repo/auth";
import type { Session } from "@repo/contracts";
import type { AdminClient } from "@repo/query/admin";
import { noindexTag } from "@repo/seo";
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
  readonly client: AdminClient;
  /** The gateway behind every auth screen; the root reads the visitor's session through it. */
  readonly auth: AuthGateway;
  /** What the sign-in pages may say about the demo, while the mock stands in for the API. */
  readonly demo: DemoGuide | undefined;
}

export const Route = createRootRouteWithContext<RouterContext>()({
  // Before every page, on the server and again in the browser, so that the guards of the pages below decide alike.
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
      // On every page, the 404 included. A page that names its own robots tag replaces this one rather than adding a second.
      noindexTag(),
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
  // A page that cannot be loaded, such as when the sign-in service does not answer, says so and offers a way on.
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
