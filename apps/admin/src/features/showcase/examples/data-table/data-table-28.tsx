import {
  columnOrdering,
  columnPinning,
  columnSizing,
  columnVisibility,
  DataTable,
  pagination,
  sorting,
  type GridState,
} from "@repo/ui/components/data-table";
import * as React from "react";
import { z } from "zod";

import { DataTableFrame } from "./data-table-frame";
import {
  DOCUMENT_SECTIONS,
  getSectionId,
  SECTION_COLUMN_DEFS,
  SECTION_FIRST_PAGE,
  SECTION_PAGE_SIZES,
} from "./data-table-sample";

/** A key unique to this table, under which the browser keeps its choices. */
export const PREFERENCES_KEY = "showcase-proposal-sections";

/** The choices kept: the columns (hidden, moved, resized, pinned), the sort and the page size. */
const SavedChoicesSchema = z.object({
  columnVisibility: z.record(z.string(), z.boolean()),
  columnOrder: z.array(z.string()),
  columnSizing: z.record(z.string(), z.number()),
  columnPinning: z.object({ start: z.array(z.string()), end: z.array(z.string()) }),
  sorting: z.array(z.object({ id: z.string(), desc: z.boolean() })),
  pageSize: z.number().int().positive(),
});

/** The choices, as they are saved. */
export type SavedChoices = z.output<typeof SavedChoicesSchema>;

/** The choices in the state, to save them. */
export function choicesOf(state: GridState): SavedChoices {
  return {
    columnVisibility: state.columnVisibility,
    columnOrder: state.columnOrder,
    columnSizing: state.columnSizing,
    columnPinning: state.columnPinning,
    sorting: state.sorting,
    pageSize: state.pagination.pageSize,
  };
}

/** Where the table starts with saved choices: as the reader left it, on the first page. */
export function initialStateOf(choices: SavedChoices): Partial<GridState> {
  const { pageSize, ...slices } = choices;
  return { ...slices, pagination: { kind: "offset", pageIndex: 0, pageSize } };
}

/** The saved choices, or `null` when there are none or they cannot be read (an older shape, a hand edit). */
export function readChoices(storage: Storage): SavedChoices | null {
  const text = storage.getItem(PREFERENCES_KEY);
  if (text === null) return null;
  try {
    const parsed = SavedChoicesSchema.safeParse(JSON.parse(text));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

/** Every column control, the sort and the pager. */
const FEATURES = [
  sorting(),
  pagination({ pageSizes: SECTION_PAGE_SIZES }),
  columnVisibility(),
  columnOrdering(),
  columnSizing(),
  columnPinning(),
];

/** Nothing to subscribe to: whether the page runs in the browser never changes once it does. */
function subscribeToNothing(): () => void {
  return (): void => undefined;
}

/** In the browser, where the saved choices can be read. */
function inBrowser(): boolean {
  return true;
}

/** On the server and in the render hydrated from it, where there is no storage. */
function onServer(): boolean {
  return false;
}

/** Writes the reader's choices on every change, the table's own follow-ups too (back to the first page after a sort). */
function saveChoices(next: GridState): void {
  window.localStorage.setItem(PREFERENCES_KEY, JSON.stringify(choicesOf(next)));
}

interface SectionsTableProps {
  readonly initialState: Partial<GridState>;
}

/** The table, started from the state given; it reads it once, on mount. */
function SectionsTable({ initialState }: SectionsTableProps): React.JSX.Element {
  return (
    <DataTable
      data={DOCUMENT_SECTIONS}
      columns={SECTION_COLUMN_DEFS}
      getRowId={getSectionId}
      aria-label="Proposal sections"
      features={FEATURES}
      initialState={initialState}
      onStateChange={saveChoices}
    />
  );
}

/** The table started from the saved choices: read once, in the browser, when it mounts. */
function SavedSectionsTable(): React.JSX.Element {
  const [initialState] = React.useState((): Partial<GridState> => {
    const saved = readChoices(window.localStorage);
    return saved === null ? SECTION_FIRST_PAGE : initialStateOf(saved);
  });
  return <SectionsTable initialState={initialState} />;
}

/**
 * The table's state can be controlled one slice at a time, or heard all at once through `onStateChange`. Here every
 * change a reader makes is saved in the browser. The server, and the first browser render hydrated from it, show the
 * defaults, so the two stay the same; the browser then starts the table again from the saved choices.
 */
export function DataTable28Example(): React.JSX.Element {
  const browser = React.useSyncExternalStore(subscribeToNothing, inBrowser, onServer);

  // TODO(#51 wiring): savedViews() — named, versioned views through the preferences store replace this hand-kept key.
  return (
    <DataTableFrame
      title="Proposal sections"
      description="Hide a column, sort one, resize another, change the page size, then reload the page: the table comes back as you left it."
    >
      {browser ? <SavedSectionsTable /> : <SectionsTable initialState={SECTION_FIRST_PAGE} />}
    </DataTableFrame>
  );
}
