import { describe, expect, it } from "vite-plus/test";

import {
  beginGridEdit,
  cancelGridEdit,
  commitGridEdit,
  gridEditIndicator,
  idleGridEdit,
  resolveGridEditValidation,
  settleGridEdit,
  updateGridEditDraft,
  type GridEditCheck,
} from "../edit-session";

const cell = { rowId: "r0", columnId: "qty" };

/** A quantity check: whole numbers pass, "?" needs the server, anything else is refused. */
function check(draft: string): GridEditCheck {
  if (draft === "?") {
    return { kind: "async" };
  }
  const value = Number(draft);
  return Number.isInteger(value) ? { kind: "valid", value } : { kind: "invalid", message: "Enter a whole number" };
}

describe("an edit session", () => {
  it("opens with the cell's text, or with a typed character that replaces it", () => {
    expect(beginGridEdit(cell, "3")).toEqual({ status: "editing", cell, initial: "3", draft: "3" });
    expect(beginGridEdit(cell, "3", "7")).toMatchObject({ draft: "7" });
    expect(gridEditIndicator(idleGridEdit())).toBeNull();
  });

  it("closes with nothing to save when the draft did not change", () => {
    expect(commitGridEdit(beginGridEdit(cell, "3"), check, "t1")).toEqual({
      session: { status: "idle" },
      effect: { kind: "unchanged" },
    });
  });

  it("commits a valid draft as a save, then closes when it is saved", () => {
    const step = commitGridEdit(updateGridEditDraft(beginGridEdit(cell, "3"), "4"), check, "t1");
    expect(step.effect).toEqual({ kind: "save", transactionId: "t1", cell, value: 4 });
    expect(gridEditIndicator(step.session)).toBe("saving");
    expect(settleGridEdit(step.session, "t1", { saved: true })).toEqual({ status: "idle" });
  });

  it("keeps a refused draft open with the message, until the person types again", () => {
    const step = commitGridEdit(updateGridEditDraft(beginGridEdit(cell, "3"), "4.5"), check, "t1");
    expect(step).toEqual({
      session: { status: "invalid", cell, initial: "3", draft: "4.5", message: "Enter a whole number" },
      effect: { kind: "none" },
    });
    expect(updateGridEditDraft(step.session, "5")).toEqual({ status: "editing", cell, initial: "3", draft: "5" });
  });

  it("waits for an asynchronous check, ignores a stale answer, and saves or refuses on the real one", () => {
    const step = commitGridEdit(updateGridEditDraft(beginGridEdit(cell, "3"), "?"), check, "t1");
    expect(step.effect).toEqual({ kind: "validate", transactionId: "t1", cell, draft: "?" });
    expect(resolveGridEditValidation(step.session, "t0", { ok: true, value: 1 }).session).toBe(step.session);
    expect(resolveGridEditValidation(step.session, "t1", { ok: true, value: 9 }).effect).toEqual({
      kind: "save",
      transactionId: "t1",
      cell,
      value: 9,
    });
    expect(resolveGridEditValidation(step.session, "t1", { ok: false, message: "Taken" }).session).toMatchObject({
      status: "invalid",
      message: "Taken",
    });
    expect(updateGridEditDraft(step.session, "8")).toMatchObject({ status: "editing", draft: "8" });
    expect(commitGridEdit(step.session, check, "t2")).toEqual({ session: step.session, effect: { kind: "none" } });
  });

  it("keeps the draft when the save fails, and commits it again even unchanged", () => {
    const saving = commitGridEdit(updateGridEditDraft(beginGridEdit(cell, "3"), "4"), check, "t1").session;
    expect(settleGridEdit(saving, "t0", { saved: true })).toBe(saving);
    const failed = settleGridEdit(saving, "t1", { saved: false, message: "Offline" });
    expect(failed).toEqual({ status: "failed", cell, initial: "3", draft: "4", message: "Offline" });
    expect(gridEditIndicator(failed)).toBe("failed");
    expect(updateGridEditDraft(saving, "9")).toBe(saving);
    expect(commitGridEdit(failed, check, "t2").effect).toEqual({ kind: "save", transactionId: "t2", cell, value: 4 });
    const revertedText = updateGridEditDraft(failed, "3");
    expect(commitGridEdit(revertedText, check, "t3").effect).toEqual({ kind: "unchanged" });
  });

  it("cancels on purpose, saying what was let go, but never a save in flight", () => {
    expect(cancelGridEdit(updateGridEditDraft(beginGridEdit(cell, "3"), "4"))).toEqual({
      session: { status: "idle" },
      discarded: "4",
    });
    expect(cancelGridEdit(idleGridEdit())).toEqual({ session: { status: "idle" }, discarded: null });
    const saving = commitGridEdit(updateGridEditDraft(beginGridEdit(cell, "3"), "4"), check, "t1").session;
    expect(cancelGridEdit(saving)).toEqual({ session: saving, discarded: null });
    expect(updateGridEditDraft(idleGridEdit(), "x")).toEqual({ status: "idle" });
    expect(commitGridEdit(idleGridEdit(), check, "t")).toEqual({ session: { status: "idle" }, effect: { kind: "none" } });
    expect(resolveGridEditValidation(idleGridEdit(), "t", { ok: true, value: 1 }).session).toEqual({ status: "idle" });
  });
});
