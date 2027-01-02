// The reason a refused change gives its reader (#51): the server's code said in the pack's words, in each language the
// kit speaks, and the server's message for a reason it sent no code for.
import { UI_KIT_LANGUAGE_PACKS } from "@repo/ui/lib/labels/all-language-packs";
import { describe, expect, it } from "vite-plus/test";

import { DEFAULT_REFUSALS_LABELS, type RefusedChange, refusalReason } from "../refusal-reason";

describe("refusalReason", () => {
  it("says an unreadable match with the column's name, and a row that is gone", () => {
    const unreadable: RefusedChange = { reason: "No", because: { code: "unreadable-match", field: "status" } };
    expect(refusalReason(unreadable, DEFAULT_REFUSALS_LABELS, (field) => field.toUpperCase())).toBe(
      "the filter on STATUS cannot be read here. Clear that filter and try again.",
    );
    expect(refusalReason(unreadable, DEFAULT_REFUSALS_LABELS)).toBe(
      "the filter on status cannot be read here. Clear that filter and try again.",
    );
    expect(refusalReason({ reason: "Gone", because: { code: "row-gone" } }, DEFAULT_REFUSALS_LABELS)).toBe(
      "this row is no longer there. The table now shows the rows as they are.",
    );
  });

  it("keeps the server's message when it sent no code", () => {
    expect(refusalReason({ reason: "Two rows are locked" }, DEFAULT_REFUSALS_LABELS)).toBe("Two rows are locked");
  });

  it("speaks each language the kit has a pack for, the English pack's words the defaults", () => {
    const gone: RefusedChange = { reason: "Gone", because: { code: "row-gone" } };
    const said = Object.values(UI_KIT_LANGUAGE_PACKS).map((pack) => refusalReason(gone, pack.dataGrid.bulkActions.refusals));
    expect(new Set(said).size).toBe(4);
    expect(UI_KIT_LANGUAGE_PACKS.en.dataGrid.bulkActions.refusals.unreadableMatch("Status")).toBe(
      DEFAULT_REFUSALS_LABELS.unreadableMatch("Status"),
    );
    expect(UI_KIT_LANGUAGE_PACKS.ms.dataGrid.editing.refusals.unreadableMatch("Status")).toBe(
      "penapis Status tidak dapat dibaca di sini. Kosongkan penapis itu dan cuba lagi.",
    );
  });
});
