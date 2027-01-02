// The mobile-cards feature's copy, in English by default; a grid passes its own through `mobileCards({ labels })`.

import { formatRowCount } from "../row-selection/row-selection-labels";

/** The copy of the cards list. */
export interface MobileCardsLabels {
  /** The button under the cards that shows the next batch: "Show 50 more rows". */
  readonly showMore: (count: number) => string;
  /** How many of the rows show as cards, beside that button: "50 of 120 rows shown". */
  readonly shown: (shown: number, total: number) => string;
}

/** "row" or "rows". */
function rows(count: number): string {
  return count === 1 ? "row" : "rows";
}

/** The English copy. */
export const DEFAULT_MOBILE_CARDS_LABELS: MobileCardsLabels = {
  showMore: (count: number): string => `Show ${formatRowCount(count)} more ${rows(count)}`,
  shown: (shown: number, total: number): string => `${formatRowCount(shown)} of ${formatRowCount(total)} ${rows(total)} shown`,
};
