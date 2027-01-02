// The copy of the saved-view picker and the saved-filter menu, in English by default. Under a language provider the
// features take the pack's words (`dataGrid.savedViews`, `dataGrid.savedFilters`); a grid's `labels` option wins over
// either, an error message at a time.

import type { SavedFilterError, SavedViewError } from "@repo/ui-kit-logic";

/** Why a saved-view command failed, as the service reports it. */
export type SavedViewFailure = SavedViewError | "store-failed" | "unsupported-version";

/** Why a saved-filter command failed, as the service reports it. */
export type SavedFilterFailure = SavedFilterError | "store-failed" | "unsupported-version";

/** The copy of the saved-view picker. */
export interface SavedViewsLabels {
  /** The trigger, with no view applied. */
  readonly trigger: string;
  /** The trigger, with a view applied. */
  readonly triggerWithView: (name: string) => string;
  readonly heading: string;
  readonly empty: string;
  /** Beside the view the grid opens with. */
  readonly defaultBadge: string;
  /** Beside the applied view when the grid no longer matches it. */
  readonly changedBadge: string;
  readonly create: string;
  readonly update: (name: string) => string;
  readonly rename: (name: string) => string;
  readonly duplicate: (name: string) => string;
  readonly setDefault: (name: string) => string;
  readonly clearDefault: (name: string) => string;
  readonly delete: (name: string) => string;
  /** The name a duplicate is offered, in the reader's language. */
  readonly copyName: (name: string) => string;
  readonly createTitle: string;
  readonly renameTitle: string;
  readonly duplicateTitle: string;
  readonly nameLabel: string;
  readonly nameHint: string;
  readonly save: string;
  readonly cancel: string;
  readonly deleteTitle: (name: string) => string;
  readonly deleteDescription: string;
  readonly deleteConfirm: string;
  readonly retry: string;
  readonly dismiss: string;
  /** What the polite live region says after a change. */
  readonly applied: (name: string) => string;
  readonly saved: (name: string) => string;
  readonly deleted: (name: string) => string;
  readonly errors: Readonly<Record<SavedViewFailure, string>>;
}

/** The English copy of the saved-view picker. */
export const DEFAULT_SAVED_VIEWS_LABELS: SavedViewsLabels = {
  trigger: "Views",
  triggerWithView: (name: string): string => `View: ${name}`,
  heading: "Saved views",
  empty: "No saved views yet",
  defaultBadge: "Opens first",
  changedBadge: "Changed",
  create: "Save as a new view…",
  update: (name: string): string => `Save changes to “${name}”`,
  rename: (name: string): string => `Rename “${name}”…`,
  duplicate: (name: string): string => `Duplicate “${name}”…`,
  setDefault: (name: string): string => `Open the table with “${name}”`,
  clearDefault: (name: string): string => `Stop opening with “${name}”`,
  delete: (name: string): string => `Delete “${name}”…`,
  copyName: (name: string): string => `${name} (copy)`,
  createTitle: "Save as a new view",
  renameTitle: "Rename the view",
  duplicateTitle: "Duplicate the view",
  nameLabel: "Name",
  nameHint: "The sort, filters, columns and density are kept. Only you see your views.",
  save: "Save",
  cancel: "Cancel",
  deleteTitle: (name: string): string => `Delete “${name}”?`,
  deleteDescription: "The view is removed for good. The table keeps showing what it shows now.",
  deleteConfirm: "Delete view",
  retry: "Try again",
  dismiss: "Dismiss",
  applied: (name: string): string => `Showing the view “${name}”`,
  saved: (name: string): string => `Saved the view “${name}”`,
  deleted: (name: string): string => `Deleted the view “${name}”`,
  errors: {
    "name-empty": "Give the view a name.",
    "name-too-long": "Use 80 characters or fewer.",
    "name-taken": "Another view already has this name. Choose a different one.",
    "not-found": "That view no longer exists. The list now shows the views you have.",
    "limit-reached": "You can keep up to 100 views. Delete one you no longer need, then try again.",
    "invalid-snapshot": "This arrangement cannot be saved as a view.",
    "store-failed": "Your views could not be saved on this device. Check that the browser allows storage, then try again.",
    "unsupported-version": "A newer version of the app saved these views, so they cannot be changed here. Reload the page.",
  },
};

/** The copy of the saved-filter menu. */
export interface SavedFiltersLabels {
  readonly trigger: string;
  readonly heading: string;
  readonly empty: string;
  readonly create: string;
  /** Why "save" is unavailable while nothing is filtered. */
  readonly nothingToSave: string;
  readonly rename: (name: string) => string;
  readonly delete: (name: string) => string;
  readonly createTitle: string;
  readonly renameTitle: string;
  readonly nameLabel: string;
  readonly nameHint: string;
  readonly save: string;
  readonly cancel: string;
  readonly deleteTitle: (name: string) => string;
  readonly deleteDescription: string;
  readonly deleteConfirm: string;
  readonly retry: string;
  readonly dismiss: string;
  readonly applied: (name: string) => string;
  readonly saved: (name: string) => string;
  readonly deleted: (name: string) => string;
  /** `already-saved`, naming the saved filter that matches the same rows. */
  readonly alreadySaved: (name: string) => string;
  readonly errors: Readonly<Record<SavedFilterFailure, string>>;
}

/** The English copy of the saved-filter menu. */
export const DEFAULT_SAVED_FILTERS_LABELS: SavedFiltersLabels = {
  trigger: "Saved filters",
  heading: "Saved filters",
  empty: "No saved filters yet",
  create: "Save the current filter…",
  nothingToSave: "Filter or search the table first",
  rename: (name: string): string => `Rename “${name}”…`,
  delete: (name: string): string => `Delete “${name}”…`,
  createTitle: "Save the current filter",
  renameTitle: "Rename the filter",
  nameLabel: "Name",
  nameHint: "The filter and the search are kept, so you can apply them again in one step.",
  save: "Save",
  cancel: "Cancel",
  deleteTitle: (name: string): string => `Delete “${name}”?`,
  deleteDescription: "The saved filter is removed for good. The table keeps its current filter.",
  deleteConfirm: "Delete filter",
  retry: "Try again",
  dismiss: "Dismiss",
  applied: (name: string): string => `Applied the filter “${name}”`,
  saved: (name: string): string => `Saved the filter “${name}”`,
  deleted: (name: string): string => `Deleted the filter “${name}”`,
  alreadySaved: (name: string): string => `This filter is already saved as “${name}”.`,
  errors: {
    "name-empty": "Give the filter a name.",
    "name-too-long": "Use 80 characters or fewer.",
    "name-taken": "Another saved filter already has this name. Choose a different one.",
    "already-saved": "This filter is already saved.",
    "not-found": "That filter no longer exists. The list now shows the filters you have.",
    "limit-reached": "You can keep up to 100 saved filters. Delete one you no longer need, then try again.",
    "invalid-filter": "This filter is too large to save.",
    "store-failed": "Your filters could not be saved on this device. Check that the browser allows storage, then try again.",
    "unsupported-version": "A newer version of the app saved these filters, so they cannot be changed here. Reload the page.",
  },
};

/** Copy to use instead of some of the saved-view picker's, with some of its error messages. */
export type SavedViewsLabelsOverrides = Partial<Omit<SavedViewsLabels, "errors">> & {
  readonly errors?: Partial<Readonly<Record<SavedViewFailure, string>>>;
};

/** Copy to use instead of some of the saved-filter menu's, with some of its error messages. */
export type SavedFiltersLabelsOverrides = Partial<Omit<SavedFiltersLabels, "errors">> & {
  readonly errors?: Partial<Readonly<Record<SavedFilterFailure, string>>>;
};

/** The picker's copy: `base` (English or a pack's), with the consumer's over it. */
export function savedViewsLabelsOver(base: SavedViewsLabels, overrides: SavedViewsLabelsOverrides = {}): SavedViewsLabels {
  return { ...base, ...overrides, errors: { ...base.errors, ...overrides.errors } };
}

/** The menu's copy: `base` (English or a pack's), with the consumer's over it. */
export function savedFiltersLabelsOver(
  base: SavedFiltersLabels,
  overrides: SavedFiltersLabelsOverrides = {},
): SavedFiltersLabels {
  return { ...base, ...overrides, errors: { ...base.errors, ...overrides.errors } };
}

/** The picker's copy: the English defaults, with the consumer's over them. */
export function resolveSavedViewsLabels(overrides: SavedViewsLabelsOverrides = {}): SavedViewsLabels {
  return savedViewsLabelsOver(DEFAULT_SAVED_VIEWS_LABELS, overrides);
}

/** The menu's copy: the English defaults, with the consumer's over them. */
export function resolveSavedFiltersLabels(overrides: SavedFiltersLabelsOverrides = {}): SavedFiltersLabels {
  return savedFiltersLabelsOver(DEFAULT_SAVED_FILTERS_LABELS, overrides);
}
