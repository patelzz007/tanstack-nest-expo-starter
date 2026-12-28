import { PasswordStrengthMeter } from "@repo/ui/components/password-strength-meter";
import * as React from "react";

export function PasswordStrengthMeterDont1Example(): React.JSX.Element {
  return (
    <div className="w-full max-w-xs">
      <PasswordStrengthMeter score={1} label="Weak" percent={25} />
    </div>
  );
}
