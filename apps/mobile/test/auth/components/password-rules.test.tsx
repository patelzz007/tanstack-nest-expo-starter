import { render, screen } from "@testing-library/react-native";

import { PasswordRules } from "../../../src/features/auth/components/password-rules";

/** What the person has typed so far: mixed case and a number, but no symbol and too short. */
const TYPED_SOME_RULES = "Abcdef1";
/** What the person has typed so far: every rule met, but under 20 characters. */
const TYPED_EVERY_RULE = "Abcdefghijklm1!";

describe("the rules under a new password", () => {
  it("lists every rule as not yet met before anything is typed, without a meter", async () => {
    await render(<PasswordRules password="" />);

    for (const rule of ["At least 15 characters", "Upper and lower case letters", "A number", "A symbol"]) {
      expect(screen.getByLabelText(`Not yet: ${rule}`)).toBeOnTheScreen();
    }
    expect(screen.queryByRole("progressbar")).toBeNull();
  });

  it("ticks off each rule as it is met, and shows the strength once something is typed", async () => {
    await render(<PasswordRules password={TYPED_SOME_RULES} title="Strength" testID="rules" />);

    expect(screen.getByLabelText("Done: Upper and lower case letters")).toBeOnTheScreen();
    expect(screen.getByLabelText("Done: A number")).toBeOnTheScreen();
    expect(screen.getByLabelText("Not yet: A symbol")).toBeOnTheScreen();
    expect(screen.getByRole("progressbar", { name: "Strength: Fair" })).toBeOnTheScreen();
    expect(screen.getByTestId("rules")).toBeOnTheScreen();
  });

  it("lists the rules once, not again inside the meter", async () => {
    await render(<PasswordRules password={TYPED_EVERY_RULE} />);

    expect(screen.getAllByText("A symbol")).toHaveLength(1);
    expect(screen.getByRole("progressbar", { name: "Password strength: Good" })).toBeOnTheScreen();
  });
});
