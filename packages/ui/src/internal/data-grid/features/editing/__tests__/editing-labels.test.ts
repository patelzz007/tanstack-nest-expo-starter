// What cell editing says in English, and what each validation problem says.
import type { GridEditProblem } from "@repo/ui-kit-logic";
import { DEFAULT_EDITING_LABELS, editProblemMessage } from "@repo/ui/internal/data-grid/features/editing/editing-labels";
import { describe, expect, it } from "vite-plus/test";

const LABELS = DEFAULT_EDITING_LABELS;

describe("cell editing's English copy", () => {
  it("names editors and says what happened to an edit", () => {
    expect(LABELS.editor("Qty", "PO-1")).toBe("Qty of PO-1");
    expect(LABELS.edit("Qty")).toBe("Edit Qty");
    expect(LABELS.editing("Qty", "PO-1")).toBe("Editing Qty of PO-1. Enter saves, Escape cancels.");
    expect(LABELS.saved("Qty", "PO-1")).toBe("Qty of PO-1 saved");
    expect(LABELS.rejected("Qty", "PO-1", "too many")).toBe("Qty of PO-1 not saved: too many");
    expect(LABELS.conflict("Qty", "PO-1")).toBe("Qty of PO-1 not saved: someone else changed it. The latest value is shown.");
    expect(LABELS.unavailable("Qty", "PO-1")).toBe("Qty of PO-1 not saved: the change did not go through. Try again.");
    expect(LABELS.undone("Qty", "PO-1")).toBe("Undone: Qty of PO-1");
    expect(LABELS.redone("Qty", "PO-1")).toBe("Redone: Qty of PO-1");
    expect(LABELS.undoStep("Qty", "PO-1")).toBe("Undo the edit to Qty of PO-1");
    expect(LABELS.redoStep("Qty", "PO-1")).toBe("Redo the edit to Qty of PO-1");
  });

  it("says each validation problem, with its numbers grouped and its plurals right", () => {
    const cases: readonly (readonly [GridEditProblem, string])[] = [
      [{ code: "required" }, "Enter a value."],
      [{ code: "not-a-number" }, "Enter a number."],
      [{ code: "too-precise", places: 0 }, "Enter a whole amount."],
      [{ code: "too-precise", places: 1 }, "Use at most 1 decimal place."],
      [{ code: "too-precise", places: 2 }, "Use at most 2 decimal places."],
      [{ code: "too-small", minimum: 1000, inclusive: true }, "Enter 1,000 or more."],
      [{ code: "too-small", minimum: 0, inclusive: false }, "Enter more than 0."],
      [{ code: "too-big", maximum: 30, inclusive: true }, "Enter 30 or less."],
      [{ code: "too-big", maximum: 30, inclusive: false }, "Enter less than 30."],
      [{ code: "too-short", minimum: 1 }, "Use at least 1 character."],
      [{ code: "too-short", minimum: 2 }, "Use at least 2 characters."],
      [{ code: "too-long", maximum: 1 }, "Use at most 1 character."],
      [{ code: "too-long", maximum: 60 }, "Use at most 60 characters."],
      [{ code: "too-few", minimum: 1 }, "Pick at least one."],
      [{ code: "too-few", minimum: 2 }, "Pick at least 2."],
      [{ code: "too-many", maximum: 1 }, "Pick only one."],
      [{ code: "too-many", maximum: 3 }, "Pick at most 3."],
      [{ code: "not-whole" }, "Enter a whole number."],
      [{ code: "invalid-option" }, "Pick one of the options."],
      [{ code: "invalid-format" }, "This is not in the right form."],
      [{ code: "invalid" }, "This value cannot be saved."],
      [{ code: "custom", message: "Pick a weekday." }, "Pick a weekday."],
    ];
    for (const [problem, said] of cases) expect(editProblemMessage(problem, LABELS.problem)).toBe(said);
  });
});
