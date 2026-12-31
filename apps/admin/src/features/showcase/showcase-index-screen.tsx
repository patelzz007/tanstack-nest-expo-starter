import { mapValue } from "@repo/ui-kit-logic";
import { Badge } from "@repo/ui/components/badge";
import { buttonVariants } from "@repo/ui/components/button";
import { IconTile } from "@repo/ui/components/icon-tile";
import { Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import type { ReactElement } from "react";

import { ShowcaseSearch } from "./components/showcase-search";
import { SHOWCASE_FEATURE_INDEX } from "./generated/feature-index";
import { familyNames, getExamples } from "./plain-examples";
import { SHOWCASE_CATALOG_ORDER, SHOWCASE_FAMILIES, type ShowcaseEntry, type ShowcaseFamily } from "./showcase-catalog";
import { SHOWCASE_FAMILY_META } from "./showcase-family-meta";
import { featureCountLabel } from "./utils/showcase-labels";

/** Feature names a component card previews. */
const PREVIEWED_FEATURES = 3;

const CARD_CLASS =
  "group/card flex w-full flex-col gap-3 rounded-xl border bg-card p-4 text-card-foreground transition-colors outline-none hover:border-foreground/20 hover:bg-accent/40 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

/** One component: its name, what it is for, how many features its page shows, and the first few of them. */
function ComponentCard({ entry }: { readonly entry: ShowcaseEntry }): ReactElement {
  const features = mapValue(SHOWCASE_FEATURE_INDEX, entry.slug, []);
  return (
    <li className="flex">
      <Link to="/components/$family" params={{ family: entry.slug }} className={CARD_CLASS}>
        <div className="flex items-start justify-between gap-3">
          <h3 className="font-mono text-sm font-semibold text-foreground">{entry.name}</h3>
          <ArrowRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
        </div>
        <p className="line-clamp-2 flex-1 text-sm text-muted-foreground">{entry.description}</p>
        <div className="flex min-w-0 items-center gap-2">
          <Badge variant="secondary" radius="full" size="sm" className="shrink-0 tabular-nums">
            {featureCountLabel(features.length)}
          </Badge>
          <span className="truncate text-xs text-muted-foreground">
            {features
              .slice(0, PREVIEWED_FEATURES)
              .map((feature): string => feature.label)
              .join(" · ")}
          </span>
        </div>
      </Link>
    </li>
  );
}

/** One family: its heading, then a card per component. */
function FamilySection({ family }: { readonly family: ShowcaseFamily }): ReactElement {
  const meta = SHOWCASE_FAMILY_META[family.id];
  const FamilyIcon = meta.icon;
  const titleId = `${family.id}-title`;
  return (
    <section id={family.id} aria-labelledby={titleId} className="flex scroll-mt-24 flex-col gap-4">
      <header className="flex items-center gap-3">
        <IconTile tone={meta.tone} size="sm">
          <FamilyIcon aria-hidden="true" />
        </IconTile>
        <div className="flex flex-col gap-0.5">
          <h2 id={titleId} className="text-lg font-semibold tracking-tight text-foreground">
            {family.title}
          </h2>
          <p className="text-sm text-muted-foreground">{meta.summary}</p>
        </div>
      </header>
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {family.components.map((entry: ShowcaseEntry): ReactElement => (
          <ComponentCard key={entry.slug} entry={entry} />
        ))}
      </ul>
    </section>
  );
}

/** The families that have examples but no documentation yet. */
function UndocumentedFamilies(): ReactElement {
  return (
    <section aria-labelledby="undocumented-title" className="flex flex-col gap-4 border-t pt-6">
      <h2 id="undocumented-title" className="text-lg font-semibold tracking-tight text-foreground">
        More examples
      </h2>
      <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {familyNames.map((family: string): ReactElement => (
          <li key={family}>
            <Link
              to="/components/$family"
              params={{ family }}
              className="flex justify-between gap-2 rounded-lg border p-3 text-sm transition-colors hover:bg-muted"
            >
              <span>{family}</span>
              <span className="text-muted-foreground">{getExamples(family).length}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The catalog: every component, family by family, as a card that opens its page. No example runs here. */
export function ShowcaseIndexScreen(): ReactElement {
  return (
    <main className="mx-auto flex max-w-6xl flex-col gap-10 p-6">
      <header className="flex flex-col gap-3">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">Components</h1>
        <p className="text-sm text-muted-foreground sm:text-base">
          {SHOWCASE_CATALOG_ORDER.length} documented components, each example running live beside the exact code that renders it.
        </p>
        <ShowcaseSearch />
      </header>
      <nav aria-label="Component families">
        <ul className="flex flex-wrap gap-2">
          {SHOWCASE_FAMILIES.map((family: ShowcaseFamily): ReactElement => (
            <li key={family.id}>
              <a href={`#${family.id}`} className={buttonVariants({ variant: "outline", size: "sm" })}>
                {family.title}
                <Badge variant="secondary" radius="full" size="sm" className="tabular-nums">
                  {family.components.length}
                </Badge>
              </a>
            </li>
          ))}
        </ul>
      </nav>
      {SHOWCASE_FAMILIES.map((family: ShowcaseFamily): ReactElement => (
        <FamilySection key={family.id} family={family} />
      ))}
      <UndocumentedFamilies />
    </main>
  );
}
