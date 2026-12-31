import { mapValue } from "@repo/ui-kit-logic";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@repo/ui/components/accordion";
import { Badge } from "@repo/ui/components/badge";
import { buttonVariants } from "@repo/ui/components/button";
import { IconTile } from "@repo/ui/components/icon-tile";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, BookOpen, CircleCheck, CircleX, Info } from "lucide-react";
import type { ReactElement, ReactNode } from "react";

import { Markdown } from "./components/markdown";
import { ShowcaseFeatures } from "./components/showcase-features";
import { ShowcaseSearch } from "./components/showcase-search";
import { SHOWCASE_FEATURE_INDEX, SHOWCASE_FEATURE_PARTS } from "./generated/feature-index";
import { showcaseNeighbours, type ShowcaseCatalogItem } from "./showcase-catalog";
import type { ShowcaseFaqEntry, ShowcaseOverview } from "./showcase-content";
import { SHOWCASE_FAMILY_META } from "./showcase-family-meta";
import type { ShowcaseFeatureSummary, ShowcasePart } from "./showcase-feature";
import { featureCountLabel } from "./utils/showcase-labels";

interface NeighbourLinkProps {
  readonly item: ShowcaseCatalogItem;
  readonly direction: "previous" | "next";
}

function NeighbourLink({ item, direction }: NeighbourLinkProps): ReactElement {
  const isNext = direction === "next";
  return (
    <Link
      to="/components/$family"
      params={{ family: item.entry.slug }}
      rel={isNext ? "next" : "prev"}
      className={`flex flex-1 flex-col gap-1 rounded-xl border bg-card p-4 text-card-foreground transition-colors outline-none hover:bg-accent/40 focus-visible:ring-3 focus-visible:ring-ring/50 ${isNext ? "items-end text-end" : "items-start"}`}
    >
      <span className="flex items-center gap-1 text-xs text-muted-foreground">
        {isNext ? null : <ArrowLeft aria-hidden="true" className="size-3.5" />}
        {isNext ? "Next" : "Previous"}
        {isNext ? <ArrowRight aria-hidden="true" className="size-3.5" /> : null}
      </span>
      <span className="font-mono text-sm font-semibold text-foreground">{item.entry.name}</span>
    </Link>
  );
}

interface GuidancePanelProps {
  readonly title: string;
  readonly icon: ReactNode;
  readonly items: readonly string[];
}

function GuidancePanel({ title, icon, items }: GuidancePanelProps): ReactElement {
  return (
    <section aria-label={title} className="flex flex-col gap-1 rounded-xl border bg-card p-5 text-card-foreground">
      <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
        {icon}
        {title}
      </h2>
      <div className="text-sm">
        <Markdown source={items.map((item: string): string => `- ${item}`).join("\n")} />
      </div>
    </section>
  );
}

/** When to reach for the component, when not to, and what to know first. */
function Guidance({ overview }: { readonly overview: ShowcaseOverview }): ReactElement {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <GuidancePanel
        title="When to use"
        icon={<CircleCheck aria-hidden="true" className="size-4 text-success" />}
        items={overview.whenToUse}
      />
      <GuidancePanel
        title="When not to use"
        icon={<CircleX aria-hidden="true" className="size-4 text-destructive" />}
        items={overview.whenNotToUse}
      />
      {overview.notes.length === 0 ? null : (
        <div className="lg:col-span-2">
          <GuidancePanel title="Notes" icon={<Info aria-hidden="true" className="size-4 text-info" />} items={overview.notes} />
        </div>
      )}
    </div>
  );
}

function FrequentlyAskedQuestions({ faq }: { readonly faq: readonly ShowcaseFaqEntry[] }): ReactElement {
  return (
    <section aria-labelledby="showcase-faq-title" className="flex flex-col gap-4">
      <h2 id="showcase-faq-title" className="text-2xl font-semibold tracking-tight">
        Frequently asked questions
      </h2>
      <Accordion>
        {faq.map(({ question, answer }: ShowcaseFaqEntry): ReactElement => (
          <AccordionItem key={question} value={question}>
            <AccordionTrigger>{question}</AccordionTrigger>
            <AccordionContent>
              <Markdown source={answer} />
            </AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
    </section>
  );
}

interface PartNavProps {
  readonly slug: string;
  readonly name: string;
  readonly parts: readonly ShowcasePart[];
  /** The part shown; absent on the component's own page, which shows every example. */
  readonly current: ShowcasePart | undefined;
}

/** The groups of a split page, as links: every example (the component's own page), then one route per group. */
function PartNav({ slug, name, parts, current }: PartNavProps): ReactElement {
  return (
    <nav aria-label={`${name} example groups`}>
      <ul className="flex flex-wrap gap-1.5 border-b pb-3">
        <li>
          <Link
            to="/components/$family"
            params={{ family: slug }}
            activeOptions={{ exact: true }}
            className={buttonVariants({ variant: current === undefined ? "secondary" : "ghost", size: "sm" })}
          >
            All examples
          </Link>
        </li>
        {parts.map((part: ShowcasePart): ReactElement => (
          <li key={part.id}>
            <Link
              to="/components/$family/$part"
              params={{ family: slug, part: part.id }}
              className={buttonVariants({ variant: part.id === current?.id ? "secondary" : "ghost", size: "sm" })}
            >
              {part.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** One group of a split component page, by its id; `undefined` when the component has no such group. */
export function showcasePartOf(slug: string, partId: string): ShowcasePart | undefined {
  return mapValue(SHOWCASE_FEATURE_PARTS, slug, []).find((part: ShowcasePart): boolean => part.id === partId);
}

export interface ShowcaseComponentScreenProps {
  readonly item: ShowcaseCatalogItem;
  /** The component's written overview; `null` while it has none. */
  readonly overview: ShowcaseOverview | null;
  /** On a group's route, the group shown; absent on the component's own page, which shows every example. */
  readonly part?: ShowcasePart | undefined;
}

/** One component's page: when to use it, every feature (live preview and code), the overview and the FAQ. */
export function ShowcaseComponentScreen({ item, overview, part }: ShowcaseComponentScreenProps): ReactElement {
  const { entry, family } = item;
  const meta = SHOWCASE_FAMILY_META[family.id];
  const FamilyIcon = meta.icon;
  const features = mapValue(SHOWCASE_FEATURE_INDEX, entry.slug, []);
  const parts = mapValue(SHOWCASE_FEATURE_PARTS, entry.slug, []);
  const shownFeatures =
    part === undefined ? features : features.filter((feature: ShowcaseFeatureSummary): boolean => feature.part === part.id);
  const { previous, next } = showcaseNeighbours(entry.slug);
  return (
    <main className="mx-auto flex max-w-5xl flex-col gap-12 p-6">
      <header className="flex flex-col gap-4 border-b pb-8">
        <ShowcaseSearch />
        <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <Link
            to="/components"
            className="rounded-md outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            All components
          </Link>
          <span aria-hidden="true">/</span>
          <span className="flex items-center gap-2">
            <IconTile tone={meta.tone} size="xs">
              <FamilyIcon aria-hidden="true" />
            </IconTile>
            {family.title}
          </span>
        </nav>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <h1 className="font-mono text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">{entry.name}</h1>
          <Link
            to="/components/$family/docs"
            params={{ family: entry.slug }}
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            <BookOpen aria-hidden="true" />
            Docs &amp; API
          </Link>
        </div>
        <p className="max-w-3xl text-base text-muted-foreground">{entry.description}</p>
        <Badge variant="secondary" radius="full" className="self-start tabular-nums">
          {featureCountLabel(features.length)}
        </Badge>
      </header>
      {overview === null ? null : <Guidance overview={overview} />}
      <section aria-labelledby="showcase-examples-title" className="flex flex-col gap-6">
        <h2 id="showcase-examples-title" className="text-2xl font-semibold tracking-tight">
          Examples
        </h2>
        {parts.length === 0 ? null : <PartNav slug={entry.slug} name={entry.name} parts={parts} current={part} />}
        {shownFeatures.length > 1 ? (
          <nav aria-label={`${entry.name} features`}>
            <ul className="flex flex-wrap gap-1.5">
              {shownFeatures.map((feature): ReactElement => (
                <li key={feature.id}>
                  <a href={`#${feature.anchor}`} className={buttonVariants({ variant: "outline", size: "xs" })}>
                    {feature.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        ) : null}
        <ShowcaseFeatures key={`${entry.slug}:${part?.id ?? ""}`} slug={entry.slug} part={part?.id} />
      </section>
      {overview === null ? null : (
        <section aria-label={`About ${entry.name}`} className="max-w-3xl">
          <Markdown source={overview.body} />
        </section>
      )}
      {overview === null ? null : <FrequentlyAskedQuestions faq={overview.faq} />}
      <nav aria-label="More components" className="flex flex-col gap-3 border-t pt-8 sm:flex-row">
        {previous === undefined ? (
          <span className="hidden flex-1 sm:block" />
        ) : (
          <NeighbourLink item={previous} direction="previous" />
        )}
        {next === undefined ? <span className="hidden flex-1 sm:block" /> : <NeighbourLink item={next} direction="next" />}
      </nav>
    </main>
  );
}
