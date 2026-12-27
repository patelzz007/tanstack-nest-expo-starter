import { Skeleton } from "@repo/ui/components/skeleton";
import { lazy, Suspense, type ComponentType, type ReactElement } from "react";

import { SHOWCASE_FEATURE_SETS, type LoadShowcaseComponent } from "./generated/feature-sets";
import { ShowcaseFeatureList } from "./showcase-feature-list";

/** One lazy element per page: a page downloads only its own examples. */
const FEATURE_SETS: ReadonlyMap<string, ReactElement> = new Map(
  [...SHOWCASE_FEATURE_SETS].map(([slug, load]: [string, LoadShowcaseComponent]): [string, ReactElement] => {
    const Features = lazy(async (): Promise<{ readonly default: ComponentType }> => {
      const module = await load();
      return { default: (): ReactElement => <ShowcaseFeatureList {...module} /> };
    });
    return [slug, <Features key={slug} />];
  }),
);

/** Shown while a component's examples download. */
function FeaturesLoading(): ReactElement {
  return (
    <div data-slot="feature-set-loading" className="flex flex-col gap-8">
      <Skeleton className="h-40 w-full rounded-lg" />
      <Skeleton className="h-40 w-full rounded-lg" />
    </div>
  );
}

/** A catalog component's features and Do / Don't pairs, loaded on demand. */
export function ShowcaseFeatures({ slug }: { readonly slug: string }): ReactElement {
  const features = FEATURE_SETS.get(slug);
  // Every catalog entry has generated features (the catalog test holds them together).
  if (features === undefined)
    throw new Error(`The showcase has no features for "${slug}": run pnpm --filter @repo/admin showcase`);
  return <Suspense fallback={<FeaturesLoading />}>{features}</Suspense>;
}
