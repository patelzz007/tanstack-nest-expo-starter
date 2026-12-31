import { strengthToneOf } from "@repo/ui-native/components/password-strength-meter";

import { passwordMeter, passwordStrength } from "../../../src/features/auth/application/auth-display";

describe("the password meter", () => {
  it.each([
    ["a weak password", "abc", "weak", "Weak"],
    ["a fair one", "Abcdef1", "fair", "Fair"],
    ["a fair one with three rules", "Abcdef1!", "fair", "Fair"],
    ["a good one", "Abcdefghijklm1!", "good", "Good"],
    ["a strong one", "Abcdefghijklmnopq1!x", "strong", "Strong"],
  ])("draws %s in the colour of its label", (_name, password, tone, label) => {
    const reading = passwordMeter(password);

    expect(passwordStrength(password).level).toBe(tone);
    expect(reading.label).toBe(label);
    expect(strengthToneOf(reading.score)).toBe(tone);
  });

  it("lists every rule, unmet, before anything is typed", () => {
    expect(passwordMeter("")).toEqual(
      expect.objectContaining({
        percent: 0,
        criteria: [
          { label: "At least 15 characters", met: false },
          { label: "Upper and lower case letters", met: false },
          { label: "A number", met: false },
          { label: "A symbol", met: false },
        ],
      }),
    );
  });
});
