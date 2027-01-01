"use client";
"use no memo";
// The React Compiler leaves this module alone (ADR-0037): TanStack's table changes in place, so a memoised read of it
// would go stale.

// The toolbar's search field (spec §5.4, §5.12). What is typed shows at once; the rows are searched once typing pauses
// for the debounce, so a long table is not filtered on every key. Escape or the clear button empties the field and
// shows every row again at once. When the rows for a search are in (at once for local rows, after the server answers
// otherwise), the number that match is announced politely, because the change happens away from the field.

import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@repo/ui/components/input-group";
import type { GlobalSearchLabels } from "@repo/ui/internal/data-grid/features/global-search/global-search-labels";
import type { GridView } from "@repo/ui/internal/data-grid/grid-runtime";
import type { RowData } from "@tanstack/react-table";
import { SearchIcon, XIcon } from "lucide-react";
import * as React from "react";

/** The props of `DataTableSearch`. */
export interface DataTableSearchProps<TData extends RowData> {
  readonly view: GridView<TData>;
  /** How long (ms) typing must pause before the rows are searched. */
  readonly debounceMs: number;
  readonly labels: GlobalSearchLabels;
}

/** The search a field's text asks for: blank text searches nothing. */
function searchOf(text: string): string {
  return text.trim() === "" ? "" : text;
}

/** A debounced search field for the whole grid, with a clear button and an announced result count. */
export function DataTableSearch<TData extends RowData>({
  view,
  debounceMs,
  labels,
}: DataTableSearchProps<TData>): React.JSX.Element {
  const { runtime } = view;
  const { update, announce, data } = runtime;
  const committed = runtime.state.globalFilter;
  const [text, setText] = React.useState(committed);
  const [seen, setSeen] = React.useState(committed);
  // The search this field sent last, so its own echo is not taken for a change from outside.
  const [sent, setSent] = React.useState<string | null>(null);
  // Whether a search was sent and its rows are not announced yet.
  const pending = React.useRef(false);
  // The count this field said last, so typing that narrows nothing does not say the same count again (#51, 12.3).
  const saidCount = React.useRef<string | null>(null);
  const input = React.useRef<HTMLInputElement>(null);
  const id = `${runtime.id}-search`;

  // A search set from outside (a controlled value, a saved view, a reset) replaces what is typed. The field's own
  // search coming back does not: the person may have typed on since it was sent.
  if (committed !== seen) {
    setSeen(committed);
    if (committed !== sent) setText(committed);
  }

  /** Sends a search now. */
  const commit = React.useCallback(
    (next: string): void => {
      pending.current = true;
      setSent(next);
      update("globalFilter", next, "user");
    },
    [update],
  );

  React.useEffect((): (() => void) | undefined => {
    const next = searchOf(text);
    if (next === committed) return undefined;
    const timer = setTimeout((): void => commit(next), debounceMs);
    return (): void => clearTimeout(timer);
  }, [text, committed, debounceMs, commit]);

  // A failed load settles the search too: the table shows the error, and a later load is not this search's answer.
  const settled = data.kind === "error" || ((data.kind === "local" || data.kind === "ready") && !data.stale);
  React.useEffect((): void => {
    if (!pending.current || !settled) return;
    pending.current = false;
    if (data.kind === "error") return;
    const counted = committed === "" || data.total === null ? null : labels.matches(data.total);
    if (counted !== null && counted === saidCount.current) return;
    saidCount.current = counted;
    if (counted !== null) announce(counted);
    else announce(committed === "" ? labels.cleared(data.total) : labels.updated);
  }, [settled, data.kind, data.total, committed, labels, announce]);

  /** Empties the field and shows every row again, without waiting. */
  const clear = (): void => {
    setText("");
    if (committed !== "") commit("");
    input.current?.focus();
  };

  /** Escape empties a field that has text; an empty field lets Escape through (to close a sheet, say). */
  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>): void => {
    if (event.key !== "Escape" || text === "") return;
    event.preventDefault();
    event.stopPropagation();
    clear();
  };

  return (
    <InputGroup role="search" aria-label={labels.label} data-slot="data-table-search" className="w-full sm:w-64">
      <label htmlFor={id} className="sr-only">
        {labels.label}
      </label>
      <InputGroupInput
        ref={input}
        id={id}
        type="search"
        value={text}
        placeholder={labels.placeholder}
        autoComplete="off"
        onChange={(event: React.ChangeEvent<HTMLInputElement>): void => setText(event.currentTarget.value)}
        onKeyDown={onKeyDown}
        className="[&::-webkit-search-cancel-button]:appearance-none"
      />
      <InputGroupAddon align="inline-start">
        <SearchIcon aria-hidden />
      </InputGroupAddon>
      {text === "" ? null : (
        <InputGroupAddon align="inline-end">
          <InputGroupButton size="icon-xs" aria-label={labels.clear} onClick={clear}>
            <XIcon aria-hidden />
          </InputGroupButton>
        </InputGroupAddon>
      )}
    </InputGroup>
  );
}
