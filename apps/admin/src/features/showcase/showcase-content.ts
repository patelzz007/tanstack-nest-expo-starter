// The shape of a component's written content (examples/<component>/overview.md and docs.md), as
// `pnpm --filter @repo/admin showcase` compiles it into generated/content.

/** One question of a component's FAQ, its answer in Markdown. */
export interface ShowcaseFaqEntry {
  readonly question: string;
  readonly answer: string;
}

/** The component page's prose: when to reach for it, an overview, and its FAQ. Every list item is inline Markdown. */
export interface ShowcaseOverview {
  readonly whenToUse: readonly string[];
  readonly whenNotToUse: readonly string[];
  readonly notes: readonly string[];
  /** The overview sections (`##` and `###`), in Markdown. */
  readonly body: string;
  readonly faq: readonly ShowcaseFaqEntry[];
}

/** An example a docs page shows inline, with its exact source. */
export interface ShowcaseDocsExample {
  readonly id: string;
  readonly label: string;
  readonly anchor: string;
  readonly file: string;
  readonly source: string;
}

/** The docs page: Markdown with two fenced blocks of its own, the API reference and an example by id. */
export interface ShowcaseDocs {
  readonly body: string;
  /** Every example the body shows, by id. */
  readonly examples: readonly ShowcaseDocsExample[];
}

export interface ShowcaseContent {
  readonly overview: ShowcaseOverview;
  readonly docs: ShowcaseDocs;
}
