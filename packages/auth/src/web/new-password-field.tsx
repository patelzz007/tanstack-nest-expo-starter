// The field for choosing a password: @repo/ui's PasswordField with the strength meter under it, filled from the same
// rules the API checks (`passwordStrength` over `PASSWORD_RULES`), and `autoComplete="new-password"` so a password
// manager offers to make one. Register, reset, accept-invite and change-password all use it, so the meter reads the same.
import { PasswordField, type PasswordFieldProps } from "@repo/ui/components/password-field";
import { PasswordStrengthMeter, type PasswordStrengthCriterion } from "@repo/ui/components/password-strength-meter";
import { forwardRef, type JSX } from "react";

import { type PasswordStrengthLevel, passwordStrength } from "../application/password-strength";

/** The meter's tiers: weak is red, fair yellow, good blue and strong green, as in the mockups. */
const SCORE: Readonly<Record<PasswordStrengthLevel, number>> = { weak: 1, fair: 2, good: 3, strong: 4 };

export interface NewPasswordFieldProps extends Omit<PasswordFieldProps, "description" | "value" | "autoComplete"> {
  /** What is typed, which the meter measures. */
  readonly value: string;
  /** The meter's heading, "Password strength" by default. */
  readonly meterTitle?: string;
}

/** A labelled new-password input with its strength meter and checklist, which appear once something is typed. */
export const NewPasswordField = forwardRef<HTMLInputElement, NewPasswordFieldProps>(function NewPasswordField(
  { value, meterTitle = "Password strength", ...props },
  ref,
): JSX.Element {
  const strength = passwordStrength(value);
  const criteria = strength.checks.map(({ label, isMet }): PasswordStrengthCriterion => ({ label, met: isMet }));

  return (
    <PasswordField
      ref={ref}
      autoComplete="new-password"
      value={value}
      // Nothing until a rule is met, as the meter draws nothing at 0%: an empty description would only add a gap.
      description={
        strength.percent === 0 ? undefined : (
          <PasswordStrengthMeter
            score={SCORE[strength.level]}
            label={strength.label}
            percent={strength.percent}
            criteria={criteria}
            labels={{ title: meterTitle }}
          />
        )
      }
      {...props}
    />
  );
});
