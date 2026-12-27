// What the generator needs from the app it generates for. The app owns all of it and passes it in, so the generator
// never imports the app.

export interface ShowcaseLayout {
  /** The app's root: every path below is relative to it. */
  readonly appRoot: string;
  /** The examples, one folder per component. */
  readonly examplesDir: string;
  /** The generated modules. */
  readonly generatedDir: string;
  /** The kit's source folder (`components/`, `lib/` inside). */
  readonly kitDir: string;
  /** The specifier prefix the app imports the kit by (`@repo/ui-native/` + `components/button`). */
  readonly kitAlias: string;
  /** The tsconfig whose program type-checks the kit (relative to the app's root). */
  readonly tsconfig: string;
  /** The app's anchor for a label ("Diagnostics & Actions" → `diagnostics-actions`). */
  readonly anchorOf: (label: string) => string;
  /** The fenced-block languages of a docs page: the API reference's, and one example's (its body is the example's id). */
  readonly fences: ShowcaseFences;
  /** The formatter's config file (absolute): generated modules are formatted the way the repository formats them. */
  readonly formatterConfig: string;
  /** What the printed messages call the showcase ("mobile showcase"). */
  readonly name: string;
  /** Whether each source is also coloured at generate time, for an app that cannot run a highlighter. */
  readonly highlight: boolean;
  /** The one-line name of where an inherited prop comes from, or `null` to leave it out. */
  readonly inheritedFrom: (declarationPath: string) => string | null;
}

export interface ShowcaseFences {
  readonly api: string;
  readonly example: string;
}

/** One catalog component, as the generator reads it. */
export interface ShowcaseCatalogComponent {
  /** The component's folder of examples and its page. */
  readonly slug: string;
  /** The component's exported name. */
  readonly name: string;
  /** The kit modules whose exports make up its API, its main one first (`button`, `lib/use-file-upload`). */
  readonly modules: readonly string[];
}
