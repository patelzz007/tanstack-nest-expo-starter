// A component's examples as plain components, for tests that render them one by one.

import type { ComponentType, ReactElement } from "react";

import { SHOWCASE_FEATURE_SETS } from "../../src/features/showcase/generated/feature-sets";
import type { ShowcaseComponentModule, ShowcaseFeature } from "../../src/features/showcase/showcase-feature";

export interface ShowcaseFeatureExample {
  readonly id: string;
  readonly label: string;
  readonly component: ComponentType;
}

export interface ShowcaseGuidelineExample {
  readonly file: string;
  readonly component: ComponentType;
}

async function moduleOf(slug: string): Promise<ShowcaseComponentModule> {
  const load = SHOWCASE_FEATURE_SETS.get(slug);
  if (load === undefined) throw new Error(`no examples for ${slug}`);
  return load();
}

function componentOf(render: () => ReactElement): ComponentType {
  return function Example(): ReactElement {
    return render();
  };
}

function exampleOf({ id, label, render }: ShowcaseFeature): ShowcaseFeatureExample {
  return { id, label, component: componentOf(render) };
}

/** A component's feature examples, in page order. */
export async function featureExamplesOf(slug: string): Promise<readonly ShowcaseFeatureExample[]> {
  return (await moduleOf(slug)).features.map(exampleOf);
}

/** Every component's feature examples, by slug. */
export async function allFeatureExamples(): Promise<ReadonlyMap<string, readonly ShowcaseFeatureExample[]>> {
  const slugs = [...SHOWCASE_FEATURE_SETS.keys()];
  const found = await Promise.all(slugs.map(featureExamplesOf));
  return new Map(slugs.map((slug, position): [string, readonly ShowcaseFeatureExample[]] => [slug, found.at(position) ?? []]));
}

/** Every component's Do / Don't sides, by slug. */
export async function allGuidelineExamples(): Promise<ReadonlyMap<string, readonly ShowcaseGuidelineExample[]>> {
  const slugs = [...SHOWCASE_FEATURE_SETS.keys()];
  const modules = await Promise.all(slugs.map(moduleOf));
  return new Map(
    slugs.map((slug, position): [string, readonly ShowcaseGuidelineExample[]] => [
      slug,
      (modules.at(position)?.guidelines ?? [])
        .flatMap((guideline) => [guideline.do, guideline.dont])
        .map((side): ShowcaseGuidelineExample => ({ file: side.file, component: componentOf(side.render) })),
    ]),
  );
}
