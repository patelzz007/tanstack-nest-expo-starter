// The labelled inputs of the auth forms, as the mockups draw them: the label above the box, a coloured icon at its start
// (blue for an email, green for a name, amber for a password), and the field's one message under it, which screen
// readers announce. Each sets what the keyboard and the phone's password manager need: the email keyboard, no
// capitals, and the autofill kind, so that a saved password is offered on sign-in and a new one is suggested on
// register. Controlled: the form owns the value and the message.
import { Field } from "@repo/ui-native/components/field";
import { Icon, type LucideIcon } from "@repo/ui-native/components/icon";
import { Input } from "@repo/ui-native/components/input";
import { PasswordInput } from "@repo/ui-native/components/password-input";
import LockIcon from "lucide-react-native/icons/lock";
import MailIcon from "lucide-react-native/icons/mail";
import UserRoundIcon from "lucide-react-native/icons/user-round";
import type { ReactElement, RefCallback } from "react";

import type { Focusable } from "../hooks/use-form-feedback";

/** What every auth field takes. */
export interface AuthFieldProps {
  readonly label: string;
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly onBlur: () => void;
  /** The field's one message, or nothing. */
  readonly error: string | undefined;
  /** For the form's feedback, which focuses the field when it is wrong. */
  readonly inputRef: RefCallback<Focusable>;
  /** The keyboard's return key: `next` moves on, `go` sends the form. */
  readonly returnKeyType?: "next" | "go" | undefined;
  readonly onSubmitEditing?: (() => void) | undefined;
  readonly testID?: string | undefined;
}

/** The icon at the start of a field's box. */
function Leading({ icon, color }: { readonly icon: LucideIcon; readonly color: string }): ReactElement {
  return <Icon icon={icon} size="sm" colorClassName={color} />;
}

/** An email address: the email keyboard, no capitals or corrections, and the account's autofill. */
export function EmailField({ label, error, inputRef, ...input }: AuthFieldProps): ReactElement {
  return (
    <Field label={label} error={error}>
      <Input
        ref={inputRef}
        {...input}
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        textContentType="username"
        placeholder="name@example.com"
        leading={<Leading icon={MailIcon} color="accent-info" />}
      />
    </Field>
  );
}

/** A person's full name, with capitals for each word. */
export function NameField({ label, error, inputRef, ...input }: AuthFieldProps): ReactElement {
  return (
    <Field label={label} error={error}>
      <Input
        ref={inputRef}
        {...input}
        autoCapitalize="words"
        autoComplete="name"
        textContentType="name"
        leading={<Leading icon={UserRoundIcon} color="accent-success" />}
      />
    </Field>
  );
}

export interface PasswordFieldProps extends AuthFieldProps {
  /** `current` offers the saved password; `new` asks the password manager to suggest one. */
  readonly purpose: "current" | "new";
}

/** A password, hidden until the eye button shows it (named after the field: "Show new password"). */
export function PasswordField({ label, error, inputRef, purpose, ...input }: PasswordFieldProps): ReactElement {
  const lowerCaseLabel = label.toLowerCase();
  return (
    <Field label={label} error={error}>
      <PasswordInput
        ref={inputRef}
        {...input}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete={purpose === "new" ? "new-password" : "current-password"}
        textContentType={purpose === "new" ? "newPassword" : "password"}
        showLabel={`Show ${lowerCaseLabel}`}
        hideLabel={`Hide ${lowerCaseLabel}`}
        leading={<Leading icon={LockIcon} color="accent-warning" />}
      />
    </Field>
  );
}
