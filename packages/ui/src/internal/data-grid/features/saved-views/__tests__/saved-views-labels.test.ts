import {
  DEFAULT_SAVED_FILTERS_LABELS,
  DEFAULT_SAVED_VIEWS_LABELS,
  resolveSavedFiltersLabels,
  resolveSavedViewsLabels,
} from "@repo/ui/internal/data-grid/features/saved-views/saved-views-labels";
import { describe, expect, it } from "vite-plus/test";

describe("saved-view and saved-filter copy", () => {
  it("names a duplicate in English by default", () => {
    expect(DEFAULT_SAVED_VIEWS_LABELS.copyName("Pipeline")).toBe("Pipeline (copy)");
  });

  it("puts the consumer's copy, and some of its error messages, over the defaults", () => {
    const views = resolveSavedViewsLabels({ trigger: "Vues", errors: { "name-taken": "Ce nom existe déjà." } });
    expect(views.trigger).toBe("Vues");
    expect(views.errors["name-taken"]).toBe("Ce nom existe déjà.");
    expect(views.errors["name-empty"]).toBe(DEFAULT_SAVED_VIEWS_LABELS.errors["name-empty"]);
    expect(resolveSavedViewsLabels()).toEqual(DEFAULT_SAVED_VIEWS_LABELS);
    expect(resolveSavedFiltersLabels()).toEqual(DEFAULT_SAVED_FILTERS_LABELS);
  });
});
