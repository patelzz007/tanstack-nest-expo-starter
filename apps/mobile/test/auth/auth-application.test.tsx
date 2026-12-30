import {
  AUTH_MESSAGES as SHARED_MESSAGES,
  AUTH_PROVIDERS as SHARED_PROVIDERS,
  passwordStrength as sharedStrength,
} from "@repo/auth";
import { DEMO_PASSWORD } from "@repo/auth/mock";
import type { RegisterInput } from "@repo/contracts";
import { act, renderHook, waitFor } from "@testing-library/react-native";

import { HOME_PATH, returnToOrHome } from "../../src/features/auth/application/access";
import { type AuthStep, type SignInCommands, useSignInCommands } from "../../src/features/auth/application/auth-commands";
import { AUTH_MESSAGES, AUTH_PROVIDERS, passwordStrength } from "../../src/features/auth/application/auth-display";
import { type SessionSnapshot, useAuthDemo, useAuthMode, useSession } from "../../src/features/auth/application/auth-queries";
import type { AuthRuntime } from "../../src/features/auth/application/auth-runtime";
import { MissingAuthRuntimeError } from "../../src/features/auth/application/auth-runtime-provider";
import { renderAuthHook } from "./auth-harness";

const ALEX = "alex@example.com";
const STRONG_PASSWORD = "A-new-password-that-is-long-9";

/** The session and the commands, as one screen sees them. */
function useSignInScreen(): { readonly session: SessionSnapshot; readonly commands: SignInCommands } {
  return { session: useSession(), commands: useSignInCommands() };
}

/** Runs a command inside `act`, as a press on a screen would. */
async function run(command: () => Promise<AuthStep>): Promise<AuthStep> {
  let step: AuthStep = { kind: "error", message: "not run" };
  await act(async (): Promise<void> => {
    step = await command();
  });
  return step;
}

/** The challenge of a sign-in that asks for a second step. */
async function twoFactorChallenge(runtime: AuthRuntime): Promise<string> {
  const outcome = await runtime.gateway.signIn({ email: "twofactor@example.com", password: DEMO_PASSWORD });
  return outcome.kind === "twoFactorRequired" ? outcome.challenge : "";
}

describe("the auth feature's session", () => {
  it("is loading until the stored session is read, then signed out on a new phone", async () => {
    const { result } = await renderAuthHook(useSession);

    await waitFor((): void => expect(result.current).toEqual({ status: "signedOut" }));
  });

  it("shows a session an earlier launch stored", async () => {
    const earlier = await renderAuthHook(useSignInScreen);
    await run(async () => earlier.result.current.commands.signIn({ email: ALEX, password: DEMO_PASSWORD }));

    const { result } = await renderAuthHook(useSession);

    await waitFor((): void => expect(result.current).toMatchObject({ status: "signedIn", session: { user: { email: ALEX } } }));
  });

  it("says which gateway answers, and what the demo note shows", async () => {
    const { result } = await renderAuthHook(() => ({ mode: useAuthMode(), demo: useAuthDemo() }));

    expect(result.current.mode).toBe("mock");
    expect(result.current.demo?.password).toBe(DEMO_PASSWORD);
  });

  it("needs the provider the app's root puts in place", async () => {
    await expect(renderHook(useSession)).rejects.toThrow(MissingAuthRuntimeError);
  });
});

describe("the sign-in commands", () => {
  it("sign in, and the session shows it before the screen moves on", async () => {
    const { result } = await renderAuthHook(useSignInScreen);

    const step = await run(async () => result.current.commands.signIn({ email: ALEX, password: DEMO_PASSWORD }));

    expect(step).toMatchObject({ kind: "go", session: { user: { email: ALEX } } });
    expect(result.current.session).toMatchObject({ status: "signedIn" });
  });

  it("stay on the form after a wrong password, and leave the session as it was", async () => {
    const { result } = await renderAuthHook(useSignInScreen);
    await waitFor((): void => expect(result.current.session.status).toBe("signedOut"));

    const step = await run(async () => result.current.commands.signIn({ email: ALEX, password: "wrong" }));

    expect(step).toEqual({ kind: "error", message: "Email or password is incorrect." });
    expect(result.current.session).toEqual({ status: "signedOut" });
  });

  it("finish a two-factor sign-in with a code or a backup code", async () => {
    const { result, runtime } = await renderAuthHook(useSignInCommands);

    expect(
      await run(async () => result.current.verifyTwoFactor(await twoFactorChallenge(runtime), { code: "123456" })),
    ).toMatchObject({
      kind: "go",
    });
    expect(
      await run(async () => result.current.redeemBackupCode(await twoFactorChallenge(runtime), { code: "ABCD-1234" })),
    ).toMatchObject({
      kind: "go",
    });
  });

  it("sign in with a passkey or a provider", async () => {
    const { result } = await renderAuthHook(useSignInCommands);

    expect(await run(async () => result.current.signInWithPasskey())).toMatchObject({ kind: "go" });
    expect(await run(async () => result.current.signInWithProvider("github"))).toMatchObject({ kind: "go" });
  });

  it("send a magic link, and sign in with it", async () => {
    const { result, runtime } = await renderAuthHook(useSignInCommands);
    const token = runtime.demo?.linkToken("magicLink", ALEX) ?? "";

    expect(await run(async () => result.current.requestMagicLink({ email: ALEX }))).toMatchObject({ kind: "checkEmail" });
    expect(await run(async () => result.current.signInWithMagicLink(token))).toMatchObject({ kind: "go" });
  });

  it("register, send the link again, and verify the address", async () => {
    const { result, runtime } = await renderAuthHook(useSignInCommands);
    const email = "sam@example.com";
    const input: RegisterInput = { name: "Sam Rivera", email, password: STRONG_PASSWORD, acceptTerms: true };

    expect(await run(async () => result.current.register(input))).toMatchObject({ kind: "verifyEmail", email });
    expect(await run(async () => result.current.resendVerification(email))).toMatchObject({ kind: "checkEmail" });
    const token = runtime.demo?.linkToken("verifyEmail", email, "Sam Rivera") ?? "";
    expect(await run(async () => result.current.verifyEmail(token))).toMatchObject({ kind: "go" });
  });

  it("ask for a reset link, and set a new password with it", async () => {
    const { result, runtime } = await renderAuthHook(useSignInCommands);
    const token = runtime.demo?.linkToken("resetPassword", ALEX) ?? "";

    expect(await run(async () => result.current.requestPasswordReset({ email: ALEX }))).toMatchObject({ kind: "checkEmail" });
    expect(
      await run(async () => result.current.resetPassword(token, { password: STRONG_PASSWORD, confirmPassword: STRONG_PASSWORD })),
    ).toMatchObject({ kind: "signIn" });
  });

  it("stay the same object between renders", async () => {
    const { result, rerender } = await renderAuthHook(useSignInCommands);
    const first = result.current;

    await rerender();

    expect(result.current).toBe(first);
  });
});

describe("where a person goes after signing in", () => {
  it.each([
    ["/account", "/account"],
    ["/todos?done=true", "/todos?done=true"],
    [undefined, HOME_PATH],
    ["//evil.example", HOME_PATH],
    ["https://evil.example", HOME_PATH],
    ["/auth/login", HOME_PATH],
  ])("goes back to %s, or the home when it is not safe", (returnTo, expected) => {
    expect(returnToOrHome(returnTo)).toBe(expected);
  });
});

describe("what the screens show without the gateway", () => {
  it("are the messages, the providers and the password meter of @repo/auth", () => {
    expect(AUTH_MESSAGES).toBe(SHARED_MESSAGES);
    expect(AUTH_PROVIDERS).toBe(SHARED_PROVIDERS);
    expect(passwordStrength(STRONG_PASSWORD)).toEqual(sharedStrength(STRONG_PASSWORD));
  });
});
