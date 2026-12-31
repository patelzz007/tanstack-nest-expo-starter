import { describe, expect, it } from "vite-plus/test";

import {
  orphanFilterWarning,
  preferencesDiscardedWarning,
  savedViewsDiscardedWarning,
  storeFailedWarning,
  unknownColumnWarning,
} from "../preferences-warnings";

describe("the preferences' warnings", () => {
  it("say what was discarded, why, and what the grid does instead", () => {
    expect(preferencesDiscardedWarning("users", "too-large")).toEqual({
      code: "preferences-discarded",
      subject: "users",
      message:
        'Saved preferences of grid "users" were discarded because the stored text is larger than the grid reads. The grid uses its defaults.',
    });
    expect(savedViewsDiscardedWarning("users", "invalid")).toEqual({
      code: "saved-views-discarded",
      subject: "users",
      message:
        'Saved views of grid "users" were discarded because they are not valid for the version they were written in. The grid starts with no saved views.',
    });
  });

  it("name the column a saved setting or filter was dropped for", () => {
    expect(unknownColumnWarning("users", "nickname")).toEqual({
      code: "unknown-saved-column",
      subject: "nickname",
      message: 'Grid "users" has no column "nickname" any more, so its saved settings for it were dropped.',
    });
    expect(orphanFilterWarning("users", "nickname")).toEqual({
      code: "orphan-saved-filter",
      subject: "nickname",
      message: 'Grid "users" has no column "nickname" any more, so its saved filter on it was dropped.',
    });
  });

  it("say which store action failed, from an error or a message", () => {
    expect(storeFailedWarning("users", "write", new Error("Quota exceeded")).message).toBe(
      'The preferences store could not write grid "users": Quota exceeded. The grid carries on without it.',
    );
    expect(storeFailedWarning("users", "read", "denied")).toEqual({
      code: "preferences-store-failed",
      subject: "users",
      message: 'The preferences store could not read grid "users": denied. The grid carries on without it.',
    });
  });
});
