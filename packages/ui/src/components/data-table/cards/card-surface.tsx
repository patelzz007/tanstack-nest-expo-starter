"use client";

// Whether a cell is drawn in a mobile card rather than a table row. The cards draw the same cells as the table, and
// both are in the page (CSS shows one), so a cell that behaves differently in a card, such as an editable one, asks
// here instead of looking at the page around it.

import * as React from "react";

const CardSurfaceContext = React.createContext(false);

/** Marks the cells inside as drawn in a card. */
export function DataTableCardSurface({ children }: { readonly children: React.ReactNode }): React.JSX.Element {
  return <CardSurfaceContext value>{children}</CardSurfaceContext>;
}

/** Whether this cell is drawn in a card. */
export function useInDataTableCard(): boolean {
  return React.use(CardSurfaceContext);
}
