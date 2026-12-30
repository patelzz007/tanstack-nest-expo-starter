import { routeHead } from "@repo/seo";
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { ExampleCard } from "../../../components/example-card";
import { showcaseItemBySlug } from "../../../features/showcase/showcase-catalog";
import { ShowcaseComponentPage } from "../../../features/showcase/showcase-component-page";
import type { ShowcaseOverview } from "../../../features/showcase/showcase-content";
import { loadShowcaseContent } from "../../../features/showcase/showcase-docs-data";
import { getExamples } from "../../../lib/examples";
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
  const item = showcaseItemBySlug(family);

  if (item !== undefined) return <ShowcaseComponentPage item={item} overview={overview} />;

  return (
    <main className="mx-auto flex max-w-5xl flex-col gap-6 p-6">
      <Link to="/components" className="text-sm text-muted-foreground underline">
        All components
      </Link>
      <h1 className="text-2xl font-semibold">{family}</h1>
      {getExamples(family).map((example) => (
        <ExampleCard key={example.name} {...example} />
      ))}
    </main>
  );
}
