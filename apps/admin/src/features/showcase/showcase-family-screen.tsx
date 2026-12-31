import { Link } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { ExampleCard } from "./components/example-card";
import { getExamples } from "./plain-examples";
import { showcaseItemBySlug } from "./showcase-catalog";
import { ShowcaseComponentScreen } from "./showcase-component-screen";
import type { ShowcaseOverview } from "./showcase-content";

export interface ShowcaseFamilyScreenProps {
  /** The family's slug, from the address. */
  readonly family: string;
  /** The component's written overview; `null` while it has none. */
  readonly overview: ShowcaseOverview | null;
}

/** A documented component's page, or the plain list of a family's examples while it has no documentation. */
export function ShowcaseFamilyScreen({ family, overview }: ShowcaseFamilyScreenProps): ReactElement {
  const item = showcaseItemBySlug(family);

  if (item !== undefined) return <ShowcaseComponentScreen item={item} overview={overview} />;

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
