// The totals feature (spec §5.5, Phase 5.2): where the aggregation feature's numbers appear. A grand-total row at the
// foot of the table, over every row the table holds (before any page), and subtotals for each group: in the group's
// own header row, in a subtotal row that closes the open group, or both. The numbers are the domain's: a subtotal is
// computed from the group's own rows, never by adding up cells.

import { type GridFeature, localisedGridFeature } from "../../grid-feature";

/** Where a group's subtotals appear. */
export type SubtotalPlacement = "header" | "row" | "both" | "none";

/** The copy of the totals feature. */
export interface TotalsLabels {
  /** The grand-total row's header. */
  readonly grandTotal: string;
  /** A subtotal row's header, after the group's name. */
  readonly subtotal: (group: string) => string;
}

/** The English copy. */
export const DEFAULT_TOTALS_LABELS: TotalsLabels = {
  grandTotal: "Grand total",
  subtotal: (group: string): string => `Subtotal, ${group}`,
};

/** How the totals feature behaves. */
export interface TotalsOptions {
  /** Whether the table ends with a grand-total row; on by default. */
  readonly grandTotal?: boolean;
  /** Where each group's subtotals appear; in its header row by default. */
  readonly subtotals?: SubtotalPlacement;
  /** Whether the grand-total row stays in view at the bottom of a scrolling table; on by default. */
  readonly sticky?: boolean;
  readonly labels?: Partial<TotalsLabels>;
}

/** What the totals feature tells the rest of the grid. */
export interface TotalsConfig {
  readonly grandTotal: boolean;
  readonly subtotals: SubtotalPlacement;
  readonly sticky: boolean;
  readonly labels: TotalsLabels;
}

declare module "../../grid-types" {
  interface GridFeatureConfig {
    readonly totals?: TotalsConfig;
  }
}

/** Grand totals and group subtotals of the aggregation feature's measures. Needs `aggregation()`. */
export function totals(options: TotalsOptions = {}): GridFeature {
  return localisedGridFeature(
    (pack): TotalsLabels => ({ ...(pack?.totals ?? DEFAULT_TOTALS_LABELS), ...options.labels }),
    (labels: TotalsLabels): GridFeature => ({
      id: "totals",
      requires: ["aggregation"],
      tableFeatures: {},
      config: {
        totals: {
          grandTotal: options.grandTotal ?? true,
          subtotals: options.subtotals ?? "header",
          sticky: options.sticky ?? true,
          labels,
        },
      },
    }),
  );
}
