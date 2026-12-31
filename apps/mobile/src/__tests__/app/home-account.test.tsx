import { fireEvent, screen } from "@testing-library/react-native";
import { router } from "expo-router";

import { TEST_PASSWORD, landsOn, openAt, press, signedInAlready, type } from "../../../test/auth/auth-screens";

describe("the way to the account on the home screen", () => {
  it("signs in, and comes back home with nothing of signing in left behind", async () => {
    const app = await openAt("/");

    await press("Sign in");
    await landsOn(app, "/auth/login");
    await type("Email", "alex@example.com");
    await type("Password", TEST_PASSWORD);
    await fireEvent.press(screen.getByRole("button", { name: "Sign in" }));

    await landsOn(app, "/");
    expect(await screen.findByRole("button", { name: "Account" })).toBeOnTheScreen();
    expect(router.canGoBack()).toBe(false);
  });

  it("opens the account once signed in", async () => {
    await signedInAlready();
    const app = await openAt("/");

    await fireEvent.press(await screen.findByRole("button", { name: "Account" }));

    await landsOn(app, "/account");
  });
});
