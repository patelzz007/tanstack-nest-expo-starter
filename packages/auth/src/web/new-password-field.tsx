// The field for choosing a password: @repo/ui's PasswordField with the rules under it from the start, each unmet until
// it is met, and the strength meter's bar once the password meets one. Both come from the rules the API checks
// (`passwordStrength` over `PASSWORD_RULES`), and `autoComplete="new-password"` lets a password manager offer to make
// one. Register, reset, accept-invite and change-password all use it, so the rules read the same everywhere.
import { PasswordField, type PasswordFieldProps } from "@repo/ui/components/password-field";
import { PasswordStrengthMeter } from "@repo/ui/components/password-strength-meter";
import { CircleCheckBigIcon, CircleXIcon } from "lucide-react";
import { forwardRef, type JSX } from "react";

import { type PasswordStrengthLevel, passwordStrength } from "../application/password-strength";

/** The meter's tiers: weak is red, fair yellow, good blue and strong green, as in the mockups. */
const SCORE: Readonly<Record<PasswordStrengthLevel, number>> = { weak: 1, fair: 2, good: 3, strong: 4 };

/** The words of the meter and the checklist. A rule's state is said in words too, not only by its icon. */
export interface NewPasswordFieldCopy {
  readonly meterTitle: string;
  /** Read before a rule that is met, for screen readers. */
  readonly ruleMet: string;
  /** Read before a rule that is not met yet. */
  readonly ruleUnmet: string;
}

export const NEW_PASSWORD_FIELD_COPY: NewPasswordFieldCopy = {
  meterTitle: "Password strength",
  ruleMet: "Done:",
  ruleUnmet: "Not yet:",
};

export interface NewPasswordFieldProps extends Omit<PasswordFieldProps, "description" | "value" | "autoComplete"> {
  /** What is typed, which the rules and the meter measure. */
  readonly value: string;
  /** The meter's heading; the same as `copy.meterTitle`, kept for the forms that set only this. */
  readonly meterTitle?: string;
  readonly copy?: Partial<NewPasswordFieldCopy>;
}

/** A labelled new-password input, the rules it must meet, and its strength once it meets one. */
export const NewPasswordField = forwardRef<HTMLInputElement, NewPasswordFieldProps>(function NewPasswordField(
  { value, meterTitle, copy, ...props },
  ref,
): JSX.Element {
  const text: NewPasswordFieldCopy = { ...NEW_PASSWORD_FIELD_COPY, ...copy, ...(meterTitle === undefined ? {} : { meterTitle }) };
  const strength = passwordStrength(value);

  return (
    <PasswordField
      ref={ref}
      autoComplete="new-password"
      value={value}
      description={
        <div className="flex flex-col gap-2">
          {/* The kit's meter draws nothing at 0%, so the bar appears once a rule is met. */}
          {strength.percent === 0 ? null : (
            <PasswordStrengthMeter
              score={SCORE[strength.level]}
              label={strength.label}
              percent={strength.percent}
              labels={{ title: text.meterTitle }}
            />
          )}
          <ul className="space-y-1" data-slot="password-rules">
            {strength.checks.map(({ id, label, isMet }): JSX.Element => (
              <li key={id} data-met={isMet} className="flex items-center gap-1.5 text-xs">
                {isMet ? (
                  <CircleCheckBigIcon className="size-3.5 shrink-0 text-success" aria-hidden="true" />
                ) : (
                  <CircleXIcon className="size-3.5 shrink-0 text-muted-foreground/50" aria-hidden="true" />
                )}
                <span className={isMet ? "min-w-0 text-foreground" : "min-w-0 text-muted-foreground"}>
                  <span className="sr-only">{isMet ? text.ruleMet : text.ruleUnmet}</span>
                  {` ${label}`}
                </span>
              </li>
            ))}
          </ul>
        </div>
      }
      {...props}
    />
  );
});
