import { routeHead } from "@repo/seo";
import { createFileRoute, notFound } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { showcaseItemBySlug, type ShowcaseCatalogItem } from "../../../features/showcase/showcase-catalog";
import { ShowcaseComponentPage, showcasePartOf } from "../../../features/showcase/showcase-component-page";
import type { ShowcaseOverview } from "../../../features/showcase/showcase-content";
import { loadShowcaseContent } from "../../../features/showcase/showcase-docs-data";
import type { ShowcasePart } from "../../../features/showcase/showcase-feature";

interface PartData {
  readonly item: ShowcaseCatalogItem;
  readonly part: ShowcasePart;
  readonly overview: ShowcaseOverview | null;
}
import { partPage } from "../../../lib/pages";
import { SITE } from "../../../lib/site";

export const Route = createFileRoute("/components/$family/$part")({
  loader: async ({ params }): Promise<PartData> => {
    const item = showcaseItemBySlug(params.family);
    const part = showcasePartOf(params.family, params.part);
    if (item === undefined || part === undefined) throw notFound();
    const content = await loadShowcaseContent(params.family);
    return { item, part, overview: content?.overview ?? null };
  },
  head: ({ params, loaderData }) => (loaderData === undefined ? {} : routeHead(SITE, partPage(params.family, loaderData.part))),
  component: ComponentPart,
});

/** One group of a component's examples, to read or link to on its own. */
function ComponentPart(): ReactElement {
  const { item, part, overview } = Route.useLoaderData();

  return <ShowcaseComponentPage item={item} overview={overview} part={part} />;
}
