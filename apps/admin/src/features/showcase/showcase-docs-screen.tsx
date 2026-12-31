import { mapValue } from "@repo/ui-kit-logic";
import { cn } from "@repo/ui/lib/utils";
import { Link, linkOptions } from "@tanstack/react-router";
import { ArrowLeft, ArrowUpRight } from "lucide-react";
import type { ReactElement, ReactNode } from "react";

import { FeatureCode } from "./components/feature-code";
import { Markdown, type MarkdownFences } from "./components/markdown";
import { ShowcaseApiReference } from "./components/showcase-api-reference";
import { SHOWCASE_FEATURE_INDEX } from "./generated/feature-index";
import type { ApiEntry } from "./showcase-api";
import type { ShowcaseCatalogItem } from "./showcase-catalog";
import type { ShowcaseDocs, ShowcaseDocsExample } from "./showcase-content";
import type { ShowcaseFeatureSummary } from "./showcase-feature";
import { extractDocOutline, type DocHeading, type DocHeadingDepth } from "./utils/doc-outline";
import { apiAnchorOf } from "./utils/showcase-anchor";
import { API_FENCE, EXAMPLE_FENCE } from "./utils/showcase-fences";

/** The outline depth of one API entry: under the "API Reference" section. */
const API_ENTRY_DEPTH: DocHeadingDepth = 3;

/** The page's outline: the Markdown's headings, with the API reference's entries listed where its block sits. */
export function docsOutlineOf(body: string, entries: readonly ApiEntry[]): readonly DocHeading[] {
  const fenceAt = body.indexOf(`\`\`\`${API_FENCE}`);
  const before = extractDocOutline(fenceAt === -1 ? body : body.slice(0, fenceAt));
  const all = extractDocOutline(body);
  const apiHeadings = entries.map((entry: ApiEntry): DocHeading => ({
    id: apiAnchorOf(entry.name),
    text: entry.name,
    depth: API_ENTRY_DEPTH,
  }));
  return [...before, ...apiHeadings, ...all.slice(before.length)];
}

interface DocsExampleBlockProps {
  readonly slug: string;
  readonly example: ShowcaseDocsExample;
}

/** An example a docs page walks through: its exact source, and a link to it running live on the component page. */
function DocsExampleBlock({ slug, example }: DocsExampleBlockProps): ReactElement {
  // On a split page the example runs live on its own part's route.
  const part = mapValue(SHOWCASE_FEATURE_INDEX, slug, []).find(
    (feature: ShowcaseFeatureSummary): boolean => feature.id === example.id,
  )?.part;
  const live =
    part === undefined
      ? linkOptions({ to: "/components/$family", params: { family: slug } })
      : linkOptions({ to: "/components/$family/$part", params: { family: slug, part } });
  return (
    <figure className="my-5 flex flex-col gap-2">
      <FeatureCode source={example.source} title={`${example.file}.tsx`} />
      <figcaption className="flex items-center justify-between gap-3 text-sm text-muted-foreground">
        <span>{example.label}</span>
        <Link
          {...live}
          hash={example.anchor}
          className="inline-flex items-center gap-1 rounded-sm font-medium text-foreground outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          View it live
          <ArrowUpRight aria-hidden="true" className="size-3.5" />
        </Link>
      </figcaption>
    </figure>
  );
}

/** "On this page": a link to each section. */
function Outline({ headings, label }: { readonly headings: readonly DocHeading[]; readonly label: string }): ReactElement {
  return (
    <nav aria-label={label} className="flex flex-col gap-3">
      <p className="text-xs font-medium text-muted-foreground">On this page</p>
      <ul className="flex flex-col border-s border-border">
        {headings.map((heading: DocHeading): ReactElement => (
          <li key={heading.id}>
            <a
              href={`#${heading.id}`}
              className={cn(
                "block py-1 text-sm leading-snug text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50",
                heading.depth === 2 ? "ps-3" : "ps-6",
              )}
            >
              {heading.text}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export interface ShowcaseDocsScreenProps {
  readonly item: ShowcaseCatalogItem;
  readonly docs: ShowcaseDocs;
  readonly apiEntries: readonly ApiEntry[];
}

/** One component's docs: usage, guides, the generated API reference, keyboard and accessibility notes. */
export function ShowcaseDocsScreen({ item, docs, apiEntries }: ShowcaseDocsScreenProps): ReactElement {
  const { entry } = item;
  const examplesById = new Map(
    docs.examples.map((example: ShowcaseDocsExample): [string, ShowcaseDocsExample] => [example.id, example]),
  );
  const fences: MarkdownFences = new Map([
    [API_FENCE, (): ReactNode => <ShowcaseApiReference entries={apiEntries} />],
    [
      EXAMPLE_FENCE,
      (id: string): ReactNode => {
        const example = examplesById.get(id.trim());
        return example === undefined ? null : <DocsExampleBlock slug={entry.slug} example={example} />;
      },
    ],
  ]);
  return (
    <main className="mx-auto flex max-w-6xl gap-10 p-6">
      <article aria-labelledby="showcase-docs-title" className="min-w-0 flex-1">
        <header className="flex flex-col gap-3 border-b pb-6">
          <Link
            to="/components/$family"
            params={{ family: entry.slug }}
            className="flex items-center gap-1.5 self-start rounded-md text-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <ArrowLeft aria-hidden="true" className="size-3.5" />
            {entry.name} examples
          </Link>
          <h1 id="showcase-docs-title" className="font-mono text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
            {entry.name}
          </h1>
          <p className="max-w-3xl text-base text-muted-foreground">{entry.description}</p>
        </header>
        <div className="max-w-4xl">
          <Markdown source={docs.body} fences={fences} />
        </div>
      </article>
      <aside className="hidden w-56 shrink-0 xl:block">
        <div className="sticky top-6">
          <Outline headings={docsOutlineOf(docs.body, apiEntries)} label={`${entry.name} docs`} />
        </div>
      </aside>
    </main>
  );
}
