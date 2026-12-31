// The six-digit code from the authenticator app, as the two-factor screen asks for it: one cell per digit, digits only,
// with its label and its error. The schema checks it when it is sent.
import { TwoFactorCodeSchema, type TwoFactorCodeInput } from "@repo/contracts";
import { Field } from "@repo/ui-native/components/field";
import { InputOTP } from "@repo/ui-native/components/input-otp";
import type { ReactElement } from "react";

const CODE_LENGTH = 6;

/** Keeps the digits only, which is all a code holds; pasting "123 456" still fills the cells. */
function digitsOnly(value: string): string {
  return value.replace(/\D/gu, "");
}

/** A code as typed, checked: the input to send, or the message to show beside the field. */
export type CheckedCode =
  | { readonly kind: "valid"; readonly input: TwoFactorCodeInput }
  | { readonly kind: "invalid"; readonly message: string };

/** Checks a code with the schema the server uses, before it is sent. */
export function checkCode(code: string): CheckedCode {
  const result = TwoFactorCodeSchema.safeParse({ code });
  if (result.success) return { kind: "valid", input: result.data };
  return { kind: "invalid", message: result.error.issues.map(({ message }): string => message).join(" ") };
}

export interface CodeFieldProps {
  readonly label: string;
  readonly value: string;
  readonly onChange: (value: string) => void;
  /** Called with the code once all six digits are in. */
  readonly onComplete: (value: string) => void;
  readonly error: string | undefined;
  /** The code is being checked: no input. */
  readonly loading: boolean;
  readonly testID: string;
}

/** The labelled code input. */
export function CodeField({ label, value, onChange, onComplete, error, loading, testID }: CodeFieldProps): ReactElement {
  return (
    <Field label={label} error={error}>
      <InputOTP
        value={value}
        onChange={onChange}
        onComplete={onComplete}
        normalize={digitsOnly}
        length={CODE_LENGTH}
        keyboardType="number-pad"
        loading={loading}
        testID={testID}
      />
    </Field>
  );
}
