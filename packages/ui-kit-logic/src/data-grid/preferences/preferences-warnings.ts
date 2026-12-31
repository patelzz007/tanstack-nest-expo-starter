// The warnings the preferences raise (Phase 0 answer 7: only duplicate ids throw). Each is one of the grid's own
// warning values (ADR-0039): a stable code a test or a log filter can match, the grid or column it is about, and a
// message that names the grid and says what the grid did instead.

import { gridWarning, type GridWarning } from "../types/grid-warning";

/** Why stored preferences or saved views were discarded. */
export type PreferencesDiscardReason =
  | "too-large"
  | "corrupted-json"
  | "unrecognised"
  | "newer-version"
  | "invalid"
  | "other-grid";

/** The grid warning codes the preferences raise, by what happened. */
export interface PreferencesWarningCodes {
  readonly discarded: "preferences-discarded";
  readonly unknownColumn: "unknown-saved-column";
  readonly orphanFilter: "orphan-saved-filter";
  readonly storeFailed: "preferences-store-failed";
  readonly viewsDiscarded: "saved-views-discarded";
}

/** The stable codes of the preferences' warnings. */
export const PREFERENCES_WARNING_CODES: PreferencesWarningCodes = {
  discarded: "preferences-discarded",
  unknownColumn: "unknown-saved-column",
  orphanFilter: "orphan-saved-filter",
  storeFailed: "preferences-store-failed",
  viewsDiscarded: "saved-views-discarded",
};

const DISCARD_REASONS: Readonly<Record<PreferencesDiscardReason, string>> = {
  "too-large": "the stored text is larger than the grid reads",
  "corrupted-json": "the stored text is not JSON",
  unrecognised: "the stored value is not a preferences document",
  "newer-version": "a newer version of the grid wrote them",
  invalid: "they are not valid for the version they were written in",
  "other-grid": "they belong to another grid",
};

/** Stored preferences that could not be read, so the grid starts from its defaults. */
export function preferencesDiscardedWarning(gridId: string, reason: PreferencesDiscardReason): GridWarning {
  return gridWarning(
    PREFERENCES_WARNING_CODES.discarded,
    gridId,
    `Saved preferences of grid "${gridId}" were discarded because ${DISCARD_REASONS[reason]}. The grid uses its defaults.`,
  );
}

/** Stored saved views that could not be read, so the grid starts with none. */
export function savedViewsDiscardedWarning(gridId: string, reason: PreferencesDiscardReason): GridWarning {
  return gridWarning(
    PREFERENCES_WARNING_CODES.viewsDiscarded,
    gridId,
    `Saved views of grid "${gridId}" were discarded because ${DISCARD_REASONS[reason]}. The grid starts with no saved views.`,
  );
}

/** A saved column that the grid no longer has, dropped from the preferences. */
export function unknownColumnWarning(gridId: string, columnId: string): GridWarning {
  return gridWarning(
    PREFERENCES_WARNING_CODES.unknownColumn,
    columnId,
    `Grid "${gridId}" has no column "${columnId}" any more, so its saved settings for it were dropped.`,
  );
}

/** A saved filter whose column the grid no longer has, dropped from the preferences. */
export function orphanFilterWarning(gridId: string, columnId: string): GridWarning {
  return gridWarning(
    PREFERENCES_WARNING_CODES.orphanFilter,
    columnId,
    `Grid "${gridId}" has no column "${columnId}" any more, so its saved filter on it was dropped.`,
  );
}

/** The store refused to read or write, so the grid carries on without what it would have kept. */
export function storeFailedWarning(gridId: string, action: "read" | "write" | "remove", error: Error | string): GridWarning {
  const detail = error instanceof Error ? error.message : error;
  return gridWarning(
    PREFERENCES_WARNING_CODES.storeFailed,
    gridId,
    `The preferences store could not ${action} grid "${gridId}": ${detail}. The grid carries on without it.`,
  );
}
