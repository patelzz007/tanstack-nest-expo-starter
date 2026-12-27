import { z } from "zod";

/**
 * Resolving a state update the way React's `setState`, TanStack Table and headless-tree pass one: the next value
 * itself, or a function of the previous value. One helper holds that check, so each state handler only says what the
 * previous value is.
 */
/** Whether an update is a function of the previous value rather than the next value itself. */
function isUpdater<T>(update: T | ((previous: T) => T)): update is (previous: T) => T {
  return z.instanceof(Function).safeParse(update).success;
}

/** The value after `update`, given the value before it. */
export function applyStateUpdate<T>(update: T | ((previous: T) => T), previous: T): T {
  return isUpdater(update) ? update(previous) : update;
}
