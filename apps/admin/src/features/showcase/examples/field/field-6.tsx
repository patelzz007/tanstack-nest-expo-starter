import { Field, FieldDescription, FieldGroup, FieldLabel } from "@repo/ui/components/field";
import { InputOTP, InputOTPGroup, InputOTPSeparator, InputOTPSlot } from "@repo/ui/components/input-otp";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue, type SelectOption } from "@repo/ui/components/select";
import * as React from "react";

const VERIFICATION_METHOD_OPTIONS: readonly SelectOption<string>[] = [
  { value: "email", label: "Email Address" },
  { value: "sms", label: "SMS Text Message" },
  { value: "app", label: "Authenticator App" },
];

export function Field6Example(): React.JSX.Element {
  return (
    <div className="mx-auto w-full max-w-xs">
      <FieldGroup>
        <Field>
          {/* The label's `htmlFor` names the trigger, a button, and a press on the label opens the list. */}
          <FieldLabel htmlFor="verification-method">Verification Method</FieldLabel>
          <Select items={VERIFICATION_METHOD_OPTIONS} defaultValue="email">
            <SelectTrigger id="verification-method">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {VERIFICATION_METHOD_OPTIONS.map((option: SelectOption<string>): React.JSX.Element => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <FieldDescription>Choose how you want to receive your security code.</FieldDescription>
        </Field>
        <Field>
          <FieldLabel htmlFor="otp-code">Security Code</FieldLabel>
          <InputOTP id="otp-code" maxLength={6}>
            <InputOTPGroup>
              <InputOTPSlot index={0} />
              <InputOTPSlot index={1} />
              <InputOTPSlot index={2} />
            </InputOTPGroup>
            <InputOTPSeparator />
            <InputOTPGroup>
              <InputOTPSlot index={3} />
              <InputOTPSlot index={4} />
              <InputOTPSlot index={5} />
            </InputOTPGroup>
          </InputOTP>
          <FieldDescription>Enter the 6-digit code to verify your identity.</FieldDescription>
        </Field>
      </FieldGroup>
    </div>
  );
}
