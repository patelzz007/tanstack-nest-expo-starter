// The shared feedback of the auth forms: which field gets focus, and where a command's message is shown.

import { act, renderHook } from "@testing-library/react-native";

import type { AuthStep } from "../../../src/features/auth/application/auth-commands";
import { useAuthCommand } from "../../../src/features/auth/hooks/use-auth-command";
import { type Focusable, messageFor, useFormFeedback } from "../../../src/features/auth/hooks/use-form-feedback";

type Field = "email" | "password" | "terms";
const FIELDS: readonly Field[] = ["email", "password", "terms"];

/** An input that counts how often it was focused. */
function input(): Focusable & { focused: number } {
  const counted = {
    focused: 0,
    focus: (): void => {
      counted.focused += 1;
    },
  };
  return counted;
}

/** The feedback of a form with the three fields, the first two of them inputs. */
async function renderFeedback(): Promise<{
  readonly current: () => ReturnType<typeof useFormFeedback<Field>>;
  readonly email: ReturnType<typeof input>;
  readonly password: ReturnType<typeof input>;
}> {
  const { result } = await renderHook(() => useFormFeedback(FIELDS));
  const email = input();
  const password = input();
  await act(async (): Promise<void> => {
    result.current.inputRef("email")(email);
    result.current.inputRef("password")(password);
  });
  return { current: () => result.current, email, password };
}

describe("the feedback of a form", () => {
  it("gives the same ref for a field every time", async () => {
    const { current } = await renderFeedback();

    expect(current().inputRef("email")).toBe(current().inputRef("email"));
    expect(current().inputRef("email")).not.toBe(current().inputRef("password"));
  });

  it("shows a message beside its field and focuses it", async () => {
    const { current, password } = await renderFeedback();

    await act(async (): Promise<void> => current().show({ message: "Wrong", field: "password" }));

    expect(current().fieldError("password")).toBe("Wrong");
    expect(current().fieldError("email")).toBeUndefined();
    expect(current().formError).toBeNull();
    expect(password.focused).toBe(1);
  });

  it("shows a message for the whole form when it names no field, or one the form does not have", async () => {
    const { current, email, password } = await renderFeedback();

    await act(async (): Promise<void> => current().show({ message: "Offline" }));
    expect(current().formError).toBe("Offline");

    await act(async (): Promise<void> => current().show({ message: "Bad code", field: "code" }));
    expect(current().formError).toBe("Bad code");
    expect(email.focused + password.focused).toBe(0);
  });

  it("clears the message of a field once it changes, and leaves the others", async () => {
    const { current } = await renderFeedback();
    await act(async (): Promise<void> => current().show({ message: "Wrong", field: "password" }));

    await act(async (): Promise<void> => current().clearField("email"));
    expect(current().fieldError("password")).toBe("Wrong");

    await act(async (): Promise<void> => current().clearField("password"));
    expect(current().fieldError("password")).toBeUndefined();

    await act(async (): Promise<void> => current().show({ message: "Offline" }));
    await act(async (): Promise<void> => current().clear());
    expect(current().formError).toBeNull();
  });

  it("focuses the first invalid field that has an input, in the form's order", async () => {
    const { current, email, password } = await renderFeedback();

    await act(async (): Promise<void> => current().focusFirst((field): boolean => field !== "email"));
    expect(password.focused).toBe(1);

    // The checkbox has no input to focus; nothing else is wrong.
    await act(async (): Promise<void> => current().focusFirst((field): boolean => field === "terms"));
    expect(email.focused + password.focused).toBe(1);
  });

  it("forgets an input once it is gone", async () => {
    const { current, email } = await renderFeedback();

    await act(async (): Promise<void> => {
      current().inputRef("email")(null);
    });
    await act(async (): Promise<void> => current().show({ message: "Wrong", field: "email" }));

    expect(email.focused).toBe(0);
    expect(current().fieldError("email")).toBe("Wrong");
  });

  it("names a field's own message before the command's", async () => {
    const { current } = await renderFeedback();
    await act(async (): Promise<void> => current().show({ message: "Wrong", field: "email" }));

    expect(messageFor({ errors: [undefined, { message: "Enter an email" }] }, current(), "email")).toBe("Enter an email");
    expect(messageFor({ errors: [] }, current(), "email")).toBe("Wrong");
    expect(messageFor({ errors: [] }, current(), "password")).toBeUndefined();
  });
});

describe("a form's command", () => {
  it("runs one command at a time, and shows an error step on the form", async () => {
    const show = jest.fn();
    const clear = jest.fn();
    const onNextStep = jest.fn();
    const { result } = await renderHook(() => useAuthCommand<"password">({ show, clear }, onNextStep));
    let answer: (step: { readonly kind: "error"; readonly message: string }) => void = (): void => undefined;
    const second = jest.fn();

    let first: Promise<void> = Promise.resolve();
    await act(async (): Promise<void> => {
      first = result.current.run("password", () => new Promise((resolve): void => void (answer = resolve)));
    });
    expect(result.current.pending).toBe("password");
    await act(async (): Promise<void> => result.current.run("password", second));
    await act(async (): Promise<void> => {
      answer({ kind: "error", message: "Offline" });
      await first;
    });

    expect(second).not.toHaveBeenCalled();
    expect(clear).toHaveBeenCalledTimes(1);
    expect(show).toHaveBeenCalledWith({ kind: "error", message: "Offline" });
    expect(onNextStep).not.toHaveBeenCalled();
    expect(result.current.pending).toBeNull();
  });

  it("hands any other step to the screen, and stores a pending value that is a function", async () => {
    const onNextStep = jest.fn();
    const { result } = await renderHook(() => useAuthCommand<() => void>({ show: jest.fn(), clear: jest.fn() }, onNextStep));
    const marker = (): void => undefined;
    let answer: (step: { readonly kind: "signIn"; readonly message: string }) => void = (): void => undefined;

    let running: Promise<void> = Promise.resolve();
    await act(async (): Promise<void> => {
      running = result.current.run(marker, () => new Promise((resolve): void => void (answer = resolve)));
    });
    expect(result.current.pending).toBe(marker);
    await act(async (): Promise<void> => {
      answer({ kind: "signIn", message: "Changed" });
      await running;
    });

    expect(onNextStep).toHaveBeenCalledWith({ kind: "signIn", message: "Changed" });
  });

  it("can run again after a command that threw", async () => {
    const { result } = await renderHook(() => useAuthCommand<"x">({ show: jest.fn(), clear: jest.fn() }, jest.fn()));

    await act(async (): Promise<void> => {
      await expect(result.current.run("x", () => Promise.reject(new Error("Bug")))).rejects.toThrow("Bug");
    });
    const offline: AuthStep = { kind: "error", message: "Offline" };
    const next = jest.fn(async (): Promise<AuthStep> => offline);
    await act(async (): Promise<void> => result.current.run("x", next));

    expect(next).toHaveBeenCalled();
    expect(result.current.pending).toBeNull();
  });
});
