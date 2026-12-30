/** What `matchMedia` gives in the tests: a query that never matches. */
interface UnmatchedQuery {
  readonly matches: false;
  readonly addEventListener: () => void;
  readonly removeEventListener: () => void;
  readonly addListener: () => void;
  readonly removeListener: () => void;
}

/**
 * Stands in for `window.matchMedia`, which jsdom lacks: no query matches, so the system theme is light and no motion is
 * reduced. It has the old `addListener` too, which next-themes still calls.
 */
export function unmatchedMedia(): UnmatchedQuery {
  return {
    matches: false,
    addEventListener: (): void => {},
    removeEventListener: (): void => {},
    addListener: (): void => {},
    removeListener: (): void => {},
  };
}
