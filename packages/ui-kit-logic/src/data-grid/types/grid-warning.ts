// What the grid says when it is configured wrongly but can still render (ADR-0039). Every warning is a value with a
// code, so tests and a consumer's logger can tell them apart. Only duplicate row or column ids throw.

/** Why the grid warns. */
export type GridWarningCode =
  /** A feature needs another feature that is not in the list; the feature is turned off. */
  | "feature-missing-dependency"
  /** A feature is listed more than once; the first one is kept. */
  | "feature-repeated"
  /** A feature's setup threw; the feature runs without it. */
  | "feature-setup-failed"
  /** A filter names no column. */
  | "filter-without-column"
  /** Saved preferences name a column that no longer exists; it is dropped. */
  | "unknown-saved-column"
  /** A saved filter names a column that no longer exists; it is dropped. */
  | "orphan-saved-filter"
  /** Saved preferences could not be read or migrated; they are discarded. */
  | "preferences-discarded"
  /** The preferences store could not read, write or remove; the grid carries on without it. */
  | "preferences-store-failed"
  /** Saved views could not be read or migrated; the grid starts with none. */
  | "saved-views-discarded"
  /** An option has a value the feature cannot use; the default is used. */
  | "invalid-option";

/** One warning: its code, what it is about (a feature id, a column id, a key) and a sentence for a developer. */
export interface GridWarning {
  readonly code: GridWarningCode;
  readonly subject: string;
  readonly message: string;
}

/** A warning value. */
export function gridWarning(code: GridWarningCode, subject: string, message: string): GridWarning {
  return { code, subject, message };
}
