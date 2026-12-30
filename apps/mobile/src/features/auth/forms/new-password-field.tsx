// The field for choosing a password, on register and on reset: the password field with the rules the API checks under
// it, listed from the first render so that nobody has to guess them, and the strength meter once something is typed.
// They guide; only the form's schema decides what is accepted.
import type { ReactElement } from "react";

import { type AuthFieldProps, PasswordField } from "./auth-fields";
import { PasswordRules } from "./password-rules";

/** A new password, with the rules it meets so far and, once typed, its strength. */
export function NewPasswordField(props: AuthFieldProps): ReactElement {
  return (
    <>
      <PasswordField {...props} purpose="new" />
      <PasswordRules password={props.value} />
    </>
  );
}
