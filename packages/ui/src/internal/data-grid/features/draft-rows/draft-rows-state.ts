// The draft rows' state for one table: the new rows the person started and has not saved, newest first. It lives in
// the feature's own store (`createGridTableStores`), not in a grid slice: drafts are client-only until saved.

/** One new row the person is filling in. */
export interface GridDraft<TRow> {
  /** The draft's id, sent as the create command's `draftId`. */
  readonly id: string;
  /** Its number in the order the drafts were started, for its name. */
  readonly number: number;
  readonly row: TRow;
  readonly saving: boolean;
  /** Why the last save did not apply, or `null`. */
  readonly error: string | null;
}

/** Every draft of one table and how many were ever started. */
export interface GridDraftsState<TRow> {
  readonly drafts: readonly GridDraft<TRow>[];
  readonly started: number;
}

/** No drafts. */
export function noGridDrafts<TRow>(): GridDraftsState<TRow> {
  return { drafts: [], started: 0 };
}

/** The state with a new draft of `row` first. */
export function withNewDraft<TRow>(state: GridDraftsState<TRow>, row: TRow): GridDraftsState<TRow> {
  const number = state.started + 1;
  const draft: GridDraft<TRow> = { id: `draft-${String(number)}`, number, row, saving: false, error: null };
  return { drafts: [draft, ...state.drafts], started: number };
}

/** The state with the draft `id` changed by `change`. */
export function withDraft<TRow>(
  state: GridDraftsState<TRow>,
  id: string,
  change: (draft: GridDraft<TRow>) => GridDraft<TRow>,
): GridDraftsState<TRow> {
  return { ...state, drafts: state.drafts.map((draft: GridDraft<TRow>) => (draft.id === id ? change(draft) : draft)) };
}

/** The state without the draft `id`. */
export function withoutDraft<TRow>(state: GridDraftsState<TRow>, id: string): GridDraftsState<TRow> {
  return { ...state, drafts: state.drafts.filter((draft: GridDraft<TRow>): boolean => draft.id !== id) };
}
