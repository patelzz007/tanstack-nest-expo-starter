import { routeHead } from "@repo/seo";
import { createFileRoute, Link } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { PlaceholderPage } from "../components/layouts/placeholder-page";
import { termsPage } from "../lib/pages";
import { SITE } from "../lib/site";

export const Route = createFileRoute("/terms")({
  head: () => routeHead(SITE, termsPage()),
  component: Terms,
});

/** The terms of use: a placeholder, which an app built from this starter replaces with its own. */
function Terms(): ReactElement {
  return (
    <PlaceholderPage title="Terms of use">
      <p>This starter has no terms of use yet. This page holds their place, so that the sign-up form can link to them.</p>
      <p>
        Before you launch, replace it with your own terms. Read the{" "}
        <Link to="/privacy" className="text-foreground underline underline-offset-4">
          privacy policy
        </Link>{" "}
        too.
      </p>
    </PlaceholderPage>
  );
}
