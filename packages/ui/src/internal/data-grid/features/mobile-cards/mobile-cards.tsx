// The mobile-cards feature (plan 2.3, spec §5.12): below a breakpoint the rows show as a list of cards, the first data
// column as each card's title and the others as name and value pairs; from the breakpoint up the table shows. The
// switch is CSS only, never `matchMedia` while rendering, so a server render matches the first client render. It wraps
// the rendered table (`swapTable`, inside every other feature's `wrapTable`) and registers no TanStack part.

import { type DataTableCardsBreakpoint, DataTableCardsSwitch } from "@repo/ui/components/data-table/cards/data-table-cards";

import type { GridFeature } from "../../grid-feature";

/** How the mobile-cards feature behaves. */
export interface MobileCardsOptions {
  /** The width from which the table shows instead of the cards, as the theme names it; `md` by default. */
  readonly breakpoint?: DataTableCardsBreakpoint;
}

/** What the mobile-cards feature tells the rest of the grid. */
export interface MobileCardsConfig {
  readonly breakpoint: DataTableCardsBreakpoint;
}

declare module "../../grid-types" {
  interface GridFeatureConfig {
    readonly mobileCards?: MobileCardsConfig;
  }
}

/** The rows as cards on narrow screens, and the table on wide ones. */
export function mobileCards(options: MobileCardsOptions = {}): GridFeature {
  const breakpoint = options.breakpoint ?? "md";
  return {
    id: "mobileCards",
    requires: [],
    tableFeatures: {},
    config: { mobileCards: { breakpoint } },
    slots: {
      swapTable: (children, view) => (
        <DataTableCardsSwitch view={view} breakpoint={breakpoint}>
          {children}
        </DataTableCardsSwitch>
      ),
    },
  };
}
