import { itemAt } from "@repo/ui-kit-logic";
import { Label } from "@repo/ui/components/label";
import { PasswordInput } from "@repo/ui/components/password-input";
import { PasswordStrengthMeter } from "@repo/ui/components/password-strength-meter";
import * as React from "react";

/** The rules the sign-up form asks for. */
const RULES: readonly { readonly label: string; readonly test: RegExp }[] = [
  { label: "At least 8 characters", test: /.{8,}/u },
  { label: "An uppercase letter", test: /[A-Z]/u },
  { label: "A lowercase letter", test: /[a-z]/u },
  { label: "A number", test: /\d/u },
  { label: "A special character", test: /[^a-zA-Z0-9]/u },
];

/** What each score (0 to 4) is called. */
const LABELS: readonly string[] = ["Very weak", "Weak", "Fair", "Good", "Strong"];
const MAX_SCORE = 4;
const PERCENT_PER_SCORE = 25;

export function PasswordStrengthMeter1Example(): React.JSX.Element {
  const [password, setPassword] = React.useState<string>("Correct-horse");
  const criteria = RULES.map(({ label, test }) => ({ label, met: test.test(password) }));
  const score = Math.min(criteria.filter((criterion) => criterion.met).length, MAX_SCORE);

  const handleChange = React.useCallback((event: React.ChangeEvent<HTMLInputElement>): void => {
    setPassword(event.currentTarget.value);
  }, []);

  return (
    <div className="flex w-full max-w-md flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="usage-strength-password">Try a password</Label>
        <PasswordInput id="usage-strength-password" value={password} onChange={handleChange} autoComplete="off" />
      </div>
      <PasswordStrengthMeter
        score={score}
        label={itemAt(LABELS, score, "")}
        percent={score * PERCENT_PER_SCORE}
        criteria={criteria}
      />
    </div>
  );
}
