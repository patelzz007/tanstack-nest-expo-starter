import { describe, expect, it, vi } from "vite-plus/test";

import { isFieldInvalid, settle } from "../../src/web/account-parts";
import { done, signedOut, unavailable } from "./account-fixtures";

describe("isFieldInvalid", () => {
  it("is true only for a drawn field that holds an error", () => {
    expect(isFieldInvalid(undefined)).toBe(false);
    expect(isFieldInvalid({ errors: [] })).toBe(false);
    expect(isFieldInvalid({ errors: [{ message: "Enter your name" }] })).toBe(true);
  });
});

describe("settle", () => {
  it("hands each kind of result to its own handler", () => {
    const handlers = { onDone: vi.fn(), onError: vi.fn(), onSignedOut: vi.fn() };

    settle(done(1, "Saved."), handlers);
    settle(unavailable(), handlers);
    settle(signedOut(), handlers);

    expect(handlers.onDone).toHaveBeenCalledExactlyOnceWith(1, "Saved.");
    expect(handlers.onError).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ kind: "error" }));
    expect(handlers.onSignedOut).toHaveBeenCalledExactlyOnceWith("Your session has ended. Sign in again.");
  });
});
