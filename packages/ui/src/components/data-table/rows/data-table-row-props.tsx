"use client";
"use no memo";
// The React Compiler leaves this module alone (ADR-0037): its callers read TanStack's table, which changes in place.

// Adds props to a body row's own `<tr>` from a feature's `wrapRow` slot (ARIA, a ref, a style, a busy state). The
// renderer's `rowAttributes` slot takes data attributes only, so a feature that needs a real `aria-*` attribute, or a
// state the grid does not keep, wraps the row with this. It renders the element it is given, never an element around
// it, and passes along whatever an outer wrapper adds, so several features can wrap one row in any order.

import { useRender } from "@base-ui/react/use-render";
import type * as React from "react";

/** The props of `DataTableRowProps`: the row's element, and the props to merge into it. */
export type DataTableRowPropsProps = React.ComponentPropsWithRef<"tr"> & { readonly children: React.ReactElement };

/**
 * Renders `children`, a row's element (or another wrapper of it), with these props merged in: classes joined, styles
 * merged, handlers chained, refs composed; the element's own values win for any other prop.
 */
export function DataTableRowProps({ children, ref, ...props }: DataTableRowPropsProps): React.ReactElement {
  return useRender({ render: children, ref, props });
}
