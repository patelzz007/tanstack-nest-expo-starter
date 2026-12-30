// Every auth screen on the phone says the sign-in is a demo while the mock gateway answers (#26 review R1).
import { screen } from "@testing-library/react-native";

import { DEMO_BANNER_MESSAGE } from "../../src/features/auth/forms/demo-banner";
import { openAt } from "./auth-screens";

describe("the demo notice", () => {
  it.each([
    ["sign in", "/auth/login", "sign-in"],
    ["register", "/auth/register", "register"],
    ["forgot password", "/auth/forgot-password", "forgot-password"],
    ["reset password", "/auth/reset-password?token=expired", "reset-password"],
    ["check your email", "/auth/verify-email?email=alex%40example.com", "verify-email"],
    ["magic link", "/auth/magic-link?email=alex%40example.com", "magic-link"],
  ])("is on the %s screen", async (_name: string, url: string, testID: string) => {
    await openAt(url);

    expect(await screen.findByTestId(testID)).toBeOnTheScreen();
    expect(screen.getByTestId("demo-banner")).toHaveTextContent(DEMO_BANNER_MESSAGE);
  });
});
