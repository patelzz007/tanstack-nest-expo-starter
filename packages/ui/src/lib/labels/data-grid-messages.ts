// ============================================
// data-grid-messages.ts - The data grid's copy, from each catalogue's `dataGrid` block
// ============================================
// The same binding for every language (#51, plan 12.4): plain strings as they are, each label that takes values a
// function formatting its ICU message. Counts go through plurals (`{count, plural, one {# row} other {# rows}}`), so
// each language counts by its own rules and writes the number by Malaysian conventions (`1,234`). A label whose
// value may be unknown (`null` when a server does not count) or that takes a choice has a group of messages, one per
// case.

import type { MessageValues } from "@repo/ui-kit-logic";

import type { DataGridLabels } from "../../internal/data-grid/grid-labels";
import type ENGLISH_MESSAGES from "./messages/en.json";

/** One language's `dataGrid` block: English's shape. */
export type DataGridMessages = (typeof ENGLISH_MESSAGES)["dataGrid"];

/** Formats one message of the language at hand. */
export type DataGridMessageFormatter = (message: string, values?: MessageValues) => string;

/** The data grid's labels in one language, from its catalogue block. */
export function bindDataGridLabels(m: DataGridMessages, t: DataGridMessageFormatter): DataGridLabels {
  return {
    grid: {
      ...m.grid,
      columnMenu: (column: string): string => t(m.grid.columnMenu, { column }),
    },
  };
}
