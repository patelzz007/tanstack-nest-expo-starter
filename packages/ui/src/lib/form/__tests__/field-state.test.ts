import { resolveFieldState, type FieldState, type FieldStateInput } from "@repo/ui/lib/form/field-state";

describe("resolveFieldState", () => {
  it.each<[FieldStateInput, FieldState]>([
    [{ disabled: true, loading: true, ariaInvalid: true }, "disabled"],
    [{ loading: true, ariaInvalid: true }, "loading"],
    [{ ariaInvalid: true }, "error"],
    [{ ariaInvalid: "true" }, "error"],
    [{ ariaInvalid: "false" }, "default"],
    [{}, "default"],
  ])("reads %o as %s", (input, state) => {
    expect(resolveFieldState(input)).toBe(state);
  });
});
