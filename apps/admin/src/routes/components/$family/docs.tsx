import { routeHead } from "@repo/seo";
import { createFileRoute, notFound } from "@tanstack/react-router";
import type { ReactElement } from "react";

import {
  type ApiEntry,
  loadShowcaseApi,
  loadShowcaseContent,
  type ShowcaseCatalogItem,
  type ShowcaseDocs,
  ShowcaseDocsScreen,
  showcaseItemBySlug,
} from "../../../features/showcase";
import { docsPage } from "../../../lib/pages";
import { SITE } from "../../../lib/site";

interface DocsData {
  readonly item: ShowcaseCatalogItem;
  readonly docs: ShowcaseDocs;
  readonly apiEntries: readonly ApiEntry[];
}

export const Route = createFileRoute("/components/$family/docs")({
  loader: async ({ params }): Promise<DocsData> => {
    const item = showcaseItemBySlug(params.family);
    const [content, apiEntries] = await Promise.all([loadShowcaseContent(params.family), loadShowcaseApi(params.family)]);
    if (item === undefined || content === null) throw notFound();
    return { item, docs: content.docs, apiEntries };
  },
  head: ({ params, loaderData }) => (loaderData === undefined ? {} : routeHead(SITE, docsPage(params.family))),
  component: ComponentDocs,
});

/** One component's docs and API reference. */
function ComponentDocs(): ReactElement {
  const { item, docs, apiEntries } = Route.useLoaderData();

  return <ShowcaseDocsScreen item={item} docs={docs} apiEntries={apiEntries} />;
}
