// The todos table's own part of the toolbar: the choice of order, for the cards, and the export. The table reads its
// features once, so the feature only places the part; what the part shows (the address, the count) comes through a
// context that the table's screen provides with every render.

import type { DataTableFeature } from "@repo/ui/components/data-table";
import { createContext, type JSX, type ReactNode, use } from "react";

import { toOrder, type TodoOrder, type TodosSearch } from "../models/todos-search";
import { ExportTodos } from "./export-todos";
import { TodoOrderSelect } from "./todo-order";

/** What the toolbar's part shows and changes. */
export interface TodoToolbarValue {
  /** The search, filter and order in the address. */
  readonly search: TodosSearch;
  /** How many todos match, as far as is known. */
  readonly total: number;
  readonly onOrderChange: (order: TodoOrder | undefined) => void;
}

/** Given by the table's screen; nothing outside it. */
export const TodoToolbarContext = createContext<TodoToolbarValue | null>(null);

/**
 * The choice of order and the export. Cards have no headings to sort with, so the choice shows only where the table is
 * cards: below the `sm` breakpoint, the one `mobileCards` switches at.
 */
export function TodoToolbarPart(): JSX.Element | null {
  const value = use(TodoToolbarContext);
  if (value === null) return null;
  const { search, total, onOrderChange } = value;

  return (
    <>
      <div className="sm:hidden">
        <TodoOrderSelect value={toOrder(search)} onChange={onOrderChange} />
      </div>
      <ExportTodos search={search} total={total} />
    </>
  );
}

/** Places the part at the end of the toolbar. */
function renderToolbarPart(): ReactNode {
  return <TodoToolbarPart />;
}

/** The table's feature for its own part of the toolbar. */
export const TODO_TOOLBAR: DataTableFeature = {
  id: "todoToolbar",
  requires: [],
  tableFeatures: {},
  slots: { toolbarEnd: renderToolbarPart },
};
