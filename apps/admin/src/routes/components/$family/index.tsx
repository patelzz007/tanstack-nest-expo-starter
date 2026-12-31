import { routeHead } from "@repo/seo";
import { createFileRoute, notFound } from "@tanstack/react-router";
import type { ReactElement } from "react";

import {
  getExamples,
  loadShowcaseContent,
  ShowcaseFamilyScreen,
  showcaseItemBySlug,
  type ShowcaseOverview,
} from "../../../features/showcase";
import { familyPage } from "../../../lib/pages";
import { SITE } from "../../../lib/site";

export const Route = createFileRoute("/components/$family/")({
  loader: async ({ params }): Promise<{ readonly overview: ShowcaseOverview | null }> => {
    if (showcaseItemBySlug(params.family) === undefined && getExamples(params.family).length === 0) throw notFound();
    const content = await loadShowcaseContent(params.family);
    return { overview: content?.overview ?? null };
  },
  // A missing family has no loader data, and no head of its own: the 404 page titles itself.
  head: ({ params, loaderData }) => (loaderData === undefined ? {} : routeHead(SITE, familyPage(params.family))),
  component: ComponentFamily,
});

/** A documented component's page, or the plain list of a family's examples while it has no documentation. */
function ComponentFamily(): ReactElement {
  const { family } = Route.useParams();
  const { overview } = Route.useLoaderData();

  return <ShowcaseFamilyScreen family={family} overview={overview} />;
}
