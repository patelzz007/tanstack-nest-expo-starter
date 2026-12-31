import { Skeleton } from "@repo/ui/components/skeleton";
import { lazy, Suspense, type ComponentType, type ReactElement } from "react";

import { SHOWCASE_FEATURE_SETS, type LoadShowcaseComponent } from "../generated/feature-sets";
import { ShowcaseFeatureList } from "./showcase-feature-list";

interface FeatureSetProps {
  readonly part?: string | undefined;
}

/** Draws one component's feature list, or one part of it. */
type RenderFeatureSet = (part: string | undefined) => ReactElement;

/** One lazy component per page: a page downloads only its own examples. */
const FEATURE_SETS: ReadonlyMap<string, RenderFeatureSet> = new Map(
  [...SHOWCASE_FEATURE_SETS].map(([slug, load]: [string, LoadShowcaseComponent]): [string, RenderFeatureSet] => {
    const Features = lazy(async (): Promise<{ readonly default: ComponentType<FeatureSetProps> }> => {
      const module = await load();
      return { default: ({ part }: FeatureSetProps): ReactElement => <ShowcaseFeatureList {...module} part={part} /> };
    });
    return [slug, (part: string | undefined): ReactElement => <Features part={part} />];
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

/** A catalog component's features (or one part's) and Do / Don't pairs, loaded on demand. */
export function ShowcaseFeatures({ slug, part }: FeatureSetProps & { readonly slug: string }): ReactElement {
  const renderFeatures = FEATURE_SETS.get(slug);
  // Every catalog entry has generated features (the catalog test holds them together).
  if (renderFeatures === undefined)
    throw new Error(`The showcase has no features for "${slug}": run pnpm --filter @repo/admin showcase`);
  return <Suspense fallback={<FeaturesLoading />}>{renderFeatures(part)}</Suspense>;
}
