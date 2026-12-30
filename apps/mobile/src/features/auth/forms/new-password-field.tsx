// The field for choosing a password, on register and on reset: the password field with the strength meter under it,
// read from the same rules the API checks. The meter appears once something is typed; it guides, and only the form's
// schema decides what is accepted.
import { PasswordStrengthMeter } from "@repo/ui-native/components/password-strength-meter";
import type { ReactElement } from "react";

import { passwordMeter } from "../application/auth-display";
import { type AuthFieldProps, PasswordField } from "./auth-fields";

/** A new password, with its meter and the rules it meets so far. */
export function NewPasswordField(props: AuthFieldProps): ReactElement {
  return (
    <>
      <PasswordField {...props} purpose="new" />
      <PasswordStrengthMeter {...passwordMeter(props.value)} />
    </>
  );
}
