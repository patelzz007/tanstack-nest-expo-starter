import { describe, expect, it } from "vite-plus/test";

import { AuthUnavailableError, SignedOutError } from "../src/index";

describe("AuthUnavailableError", () => {
  it("keeps the transport's error as its cause, for logs", () => {
    const cause = new TypeError("Failed to fetch");
    const error = new AuthUnavailableError({ cause });

    expect(error).toBeInstanceOf(Error);
    expect(error.name).toBe("AuthUnavailableError");
    expect(error.message).toBe("The sign-in service could not be reached");
    expect(error.cause).toBe(cause);
  });
});

describe("SignedOutError", () => {
  it("says the session has ended", () => {
    const error = new SignedOutError();

    expect(error.name).toBe("SignedOutError");
    expect(error.message).toBe("The session has ended");
  });
});
