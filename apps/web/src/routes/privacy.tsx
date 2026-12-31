import { routeHead } from "@repo/seo";
import { createFileRoute, Link } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { PlaceholderPage } from "../components/layouts/placeholder-page";
import { privacyPage } from "../lib/pages";
import { SITE } from "../lib/site";

export const Route = createFileRoute("/privacy")({
  head: () => routeHead(SITE, privacyPage()),
  component: Privacy,
});

/** The privacy policy: a placeholder, which an app built from this starter replaces with its own. */
function Privacy(): ReactElement {
  return (
    <PlaceholderPage title="Privacy policy">
      <p>This starter has no privacy policy yet. This page holds its place, so that the sign-up form can link to it.</p>
      <p>
        Before you launch, replace it with a policy that says what you collect and why. Read the{" "}
        <Link to="/terms" className="text-foreground underline underline-offset-4">
          terms of use
        </Link>{" "}
        too.
      </p>
    </PlaceholderPage>
  );
}
