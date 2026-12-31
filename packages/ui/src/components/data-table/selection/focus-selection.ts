// Where focus goes when the control a person used disappears with the selection (the banner's or the bulk bar's
// "Clear", a bulk action that clears it): the page's checkbox, or the first row's in single mode. Without this, focus
// would fall back to the page's body and a keyboard user would start again from the top.

/** Focuses the selection's first checkbox in the grid that holds `from`. */
export function focusSelectionStart(from: Element | null): void {
  const root = from?.closest('[data-slot="data-table-root"]');
  root?.querySelector<HTMLElement>('[data-slot="data-table-select-page"], [data-slot="data-table-row-checkbox"]')?.focus();
}

/** Whether focus is inside `element`, or was lost to the page's body, so moving it takes nothing from the person. */
export function focusWithinOrLost(element: Element): boolean {
  const active = element.ownerDocument.activeElement;
  return active === element.ownerDocument.body || element.contains(active);
}
