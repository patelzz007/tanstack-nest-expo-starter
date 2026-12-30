/** @vitest-environment jsdom */
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";

import { isFieldInvalid, settle, TextField } from "../../src/web/account-parts";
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

describe("TextField", () => {
  it("keeps a given id, and is described by its error only while it has one with a message", () => {
    const { rerender } = render(<TextField id="name" label="Full name" errors={[undefined, {}]} />);
    const input = screen.getByLabelText("Full name");

    expect(input).toHaveAttribute("id", "name");
    expect(input).toHaveAttribute("aria-invalid", "false");
    expect(input).not.toHaveAttribute("aria-describedby");

    rerender(<TextField id="name" label="Full name" errors={[{ message: "Enter your name" }]} />);
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAccessibleDescription("Enter your name");
  });
});
