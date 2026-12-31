// State ownership (ADR-0033). One store per grid; each slice can be controlled on its own (`sorting` with
// `onSortingChange`), or the whole state at once (`state` with `onStateChange`). Precedence, per slice: the slice prop,
// then the whole `state`, then the grid's own store. `undefined` means "not controlled"; `null` is a value.

/** Who changed a slice: a person, the consumer through the grid's API, or a reset. */
export type GridChangeSource = "user" | "api" | "reset";

/** What a change callback is told besides the next value. */
export interface GridStateChange<TSlice extends string> {
  readonly slice: TSlice;
  readonly source: GridChangeSource;
}

/** The value of one slice: the slice prop's, else the whole state's, else the store's. */
export function pickGridSlice<TValue>(slice: TValue | undefined, whole: TValue | undefined, internal: TValue): TValue {
  if (slice !== undefined) return slice;
  if (whole !== undefined) return whole;
  return internal;
}

/** Every slice of `keys`, resolved by `pickGridSlice`. */
export function resolveGridState<TState extends object>(
  keys: readonly (keyof TState)[],
  internal: TState,
  whole: Partial<TState> | undefined,
  slices: Partial<TState>,
): TState {
  return keys.reduce<TState>(
    (resolved: TState, key: keyof TState): TState => ({
      ...resolved,
      [key]: pickGridSlice(slices[key], whole?.[key], internal[key]),
    }),
    internal,
  );
}
