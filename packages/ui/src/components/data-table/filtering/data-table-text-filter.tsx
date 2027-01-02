"use client";
"use no memo";
// The React Compiler leaves this module alone (ADR-0037), like the grid's other parts.

// A column's text filter (spec §5.3 FIL-002, FIL-003 "contains"): a labelled field whose text is applied after a short
// pause, so each keystroke does not filter (or, on a server table, load) again (spec §5.11 "filter input debounced and
// cancellable"). Escape or the clear button empties it at once.

import { Input } from "@repo/ui/components/input";
import { useDebouncedDraft } from "@repo/ui/hooks/use-debounced-draft";
import type { FilteringLabels } from "@repo/ui/internal/data-grid/features/filtering/filtering-labels";
import { XIcon } from "lucide-react";
import * as React from "react";

/** The props of `DataTableTextFilter`. */
export interface DataTableTextFilterProps {
  readonly columnId: string;
  /** The column's name in words. */
  readonly label: string;
  /** The filter's text, empty when the column is not filtered. */
  readonly value: string;
  readonly labels: FilteringLabels;
  /** How long typing pauses before the text is applied, in milliseconds. */
  readonly delayMs: number;
  /** Sets the column's filter; `null` removes it. */
  readonly onChange: (columnId: string, value: string | null) => void;
}

/** The text a filter keeps: without spaces at its ends. */
function trimmed(text: string): string {
  return text.trim();
}

/** A text field that filters one column. */
export function DataTableTextFilter(props: DataTableTextFilterProps): React.JSX.Element {
  const { columnId, label, value, labels, delayMs, onChange } = props;
  // The owner's handler changes on every render; the latest one is called, so a render does not restart the pause.
  const latest = React.useRef(onChange);
  React.useEffect((): void => {
    latest.current = onChange;
  });
  const onCommit = React.useCallback((text: string): void => latest.current(columnId, text === "" ? null : text), [columnId]);
  const { draft, setDraft, commitNow } = useDebouncedDraft({ value, onCommit, delayMs, normalize: trimmed });
  const name = labels.filterBy(label);
  const field = React.useRef<HTMLInputElement | null>(null);

  /** Empties the field at once and keeps focus in it, as the clear button goes away. */
  const clear = (): void => {
    commitNow("");
    field.current?.focus();
  };

  /** Empties the field at once on Escape, when it holds text. */
  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>): void => {
    if (event.key !== "Escape" || draft === "") return;
    event.preventDefault();
    commitNow("");
  };

  return (
    <div data-slot="data-table-text-filter" className="relative w-full sm:w-44">
      <Input
        ref={field}
        type="search"
        aria-label={name}
        placeholder={name}
        value={draft}
        onChange={(event: React.ChangeEvent<HTMLInputElement>): void => setDraft(event.currentTarget.value)}
        onKeyDown={onKeyDown}
        className="h-9 pe-8 [&::-webkit-search-cancel-button]:hidden"
      />
      {draft === "" ? null : (
        <button
          type="button"
          aria-label={labels.clearFilter(label)}
          onClick={clear}
          className="absolute end-1 top-1/2 inline-flex size-7 -translate-y-1/2 items-center justify-center rounded-sm text-muted-foreground outline-none hover:bg-accent hover:text-accent-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-hidden motion-safe:transition-colors"
        >
          <XIcon aria-hidden className="size-4" />
        </button>
      )}
    </div>
  );
}
