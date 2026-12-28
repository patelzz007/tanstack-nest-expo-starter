import type * as React from "react";

/** One feature of a component, as the search and the component page list it (plain data, safe on the server). */
export interface ShowcaseFeatureSummary {
  /** Stable id: the registry example it was ported from (`c-code-block-17`). */
  readonly id: string;
  /** What the feature shows ("Soft Wrap"). */
  readonly label: string;
  /** The feature's anchor on its component's page (`soft-wrap`), unique within the component. */
  readonly anchor: string;
  /** The id of the page part it sits on (`finding-rows`); absent when the component's page is not split. */
  readonly part?: string;
}

/**
 * One part of a component page split into several routes (`/components/<slug>/<part>`), so a component with many
 * heavy live examples never runs them all on one page.
 */
export interface ShowcasePart {
  /** The route segment (`finding-rows`). */
  readonly id: string;
  /** The part's title ("Finding rows"). */
  readonly label: string;
}

/** A feature ready to render on its component's page: its live example and that example's exact source. */
export interface ShowcaseFeature extends ShowcaseFeatureSummary {
  /** What the example shows and what it is best for, in a sentence or two. */
  readonly description: string;
  /** The example's file name in its component's folder (`code-block-17`). */
  readonly file: string;
  readonly source: string;
  /** Renders the live example (a render function, so each example keeps its own hooks). */
  readonly render: () => React.JSX.Element;
}

/** One side of a Do / Don't pair: what it says, its live example and that example's exact source. */
export interface ShowcaseGuidelineSide {
  /** The advice, in inline Markdown (`code` spans for prop values). */
  readonly text: string;
  /** The example's file name in its component's folder (`button-do-1`). */
  readonly file: string;
  readonly source: string;
  readonly render: () => React.JSX.Element;
}

/** A Do / Don't pair: the right way and the wrong way to use a component, both live. */
export interface ShowcaseGuideline {
  readonly title: string;
  readonly do: ShowcaseGuidelineSide;
  readonly dont: ShowcaseGuidelineSide;
}

/** One component's generated module. */
export interface ShowcaseComponentModule {
  readonly features: readonly ShowcaseFeature[];
  readonly guidelines: readonly ShowcaseGuideline[];
}
