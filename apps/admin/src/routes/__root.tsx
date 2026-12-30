import type { AdminClient } from "@repo/query/admin";
import { noindexTag } from "@repo/seo";
import { createRootRouteWithContext, Outlet } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { NotFound } from "../components/not-found";
import { QueryDevtools } from "../components/query-devtools";
import { RootDocument } from "../components/root-document";

import appCss from "@repo/ui/globals.css?url";

/** What every loader can use. */
interface RouterContext {
  readonly client: AdminClient;
}

export const Route = createRootRouteWithContext<RouterContext>()({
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
