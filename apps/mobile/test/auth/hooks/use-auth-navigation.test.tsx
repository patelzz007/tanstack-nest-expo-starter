// How the auth screens move on after a step: each kind of step, and the page to come back to carried along.

import { fireEvent, screen } from "@testing-library/react-native";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { router as imperativeRouter } from "expo-router";
import { renderRouter } from "expo-router/testing-library";
import type { ReactElement } from "react";
import { Linking, Pressable, Text } from "react-native";

import type { NextStep } from "../../../src/features/auth/hooks/use-auth-command";
import { useAuthNavigation } from "../../../src/features/auth/hooks/use-auth-navigation";

const SESSION = {
  user: {
    id: "u1",
    name: "Alex",
    email: "alex@example.com",
    role: "user",
    emailVerified: true,
    twoFactorEnabled: false,
  },
  expiresAt: 0,
} satisfies Extract<NextStep, { readonly kind: "go" }>["session"];

/** A screen that follows `step` when its button is pressed, with the `returnTo` it was opened with. */
function follower(step: NextStep): () => ReactElement {
  return function Follower(): ReactElement {
    const { returnTo } = useLocalSearchParams<{ returnTo?: string }>();
    const navigation = useAuthNavigation(returnTo);
    return (
      <Pressable accessibilityRole="button" onPress={(): void => navigation.follow(step)}>
        <Text>Follow</Text>
      </Pressable>
    );
  };
}

/** A screen that only says which it is. */
function named(name: string): () => ReactElement {
  return function Named(): ReactElement {
    return <Text>{name}</Text>;
  };
}

/** The home screen, which opens the follower with `returnTo`. */
function home(returnTo: string | undefined): () => ReactElement {
  return function Home(): ReactElement {
    const router = useRouter();
    const start = (): void => router.push({ pathname: "/auth/register", params: returnTo === undefined ? {} : { returnTo } });
    return (
      <Pressable accessibilityRole="button" onPress={start}>
        <Text>Start</Text>
      </Pressable>
    );
  };
}

/** Opens a follower of `step` over the home screen, presses it, and says where that led. */
async function follow(
  step: NextStep,
  returnTo?: string,
): Promise<{ readonly pathname: string; readonly params: object; readonly canGoBack: boolean }> {
  const router = await renderRouter(
    {
      _layout: (): ReactElement => <Stack />,
      index: home(returnTo),
      todos: named("Todos"),
      "auth/_layout": (): ReactElement => <Stack />,
      "auth/register": follower(step),
      "auth/login": named("Sign in"),
      "auth/2fa": named("Two-factor"),
      "auth/verify-email": named("Verify"),
      "auth/magic-link": named("Magic link"),
    },
    { initialUrl: "/" },
  );
  await fireEvent.press(screen.getByRole("button", { name: "Start" }));
  await fireEvent.press(await screen.findByRole("button", { name: "Follow" }));
  const where = { pathname: router.getPathname(), params: router.getSearchParams(), canGoBack: imperativeRouter.canGoBack() };
  // Each follow opens the app afresh.
  await screen.unmount();
  return where;
}

describe("following a step", () => {
  it("leaves the auth screens for the page to return to, with nothing left behind", async () => {
    expect(await follow({ kind: "go", session: SESSION }, "/todos")).toEqual({ pathname: "/todos", params: {}, canGoBack: true });
    expect(await follow({ kind: "go", session: SESSION })).toEqual({ pathname: "/", params: {}, canGoBack: false });
  });

  it("opens the two-factor screen with the challenge, and the page to return to", async () => {
    expect(await follow({ kind: "twoFactor", challenge: "fake.c" }, "/todos")).toEqual({
      pathname: "/auth/2fa",
      params: { challenge: "fake.c", returnTo: "/todos" },
      canGoBack: true,
    });
  });

  it("does not carry a page to return to that leads home anyway", async () => {
    expect(await follow({ kind: "twoFactor", challenge: "fake.c" }, "https://evil.example")).toEqual({
      pathname: "/auth/2fa",
      params: { challenge: "fake.c" },
      canGoBack: true,
    });
  });

  it("opens the screens about an email", async () => {
    const email = "alex@example.com";

    expect(await follow({ kind: "verifyEmail", email, message: "Verify" })).toMatchObject({
      pathname: "/auth/verify-email",
      params: { email },
    });
    expect(await follow({ kind: "checkEmail", email, message: "Sent" })).toMatchObject({
      pathname: "/auth/magic-link",
      params: { email },
    });
  });

  it("goes back to sign in", async () => {
    expect((await follow({ kind: "signIn", message: "Changed" })).pathname).toBe("/auth/login");
    expect((await follow({ kind: "linkExpired", message: "Expired" }, "/todos")).params).toEqual({ returnTo: "/todos" });
  });

  it("opens a provider's page in the browser", async () => {
    const openURL = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);

    const { pathname } = await follow({ kind: "redirect", url: "https://accounts.example/authorize" });

    expect(openURL).toHaveBeenCalledWith("https://accounts.example/authorize");
    expect(pathname).toBe("/auth/register");
  });
});
