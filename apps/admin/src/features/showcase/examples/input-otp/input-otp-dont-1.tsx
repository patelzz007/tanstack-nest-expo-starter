import { Field, FieldLabel } from "@repo/ui/components/field";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@repo/ui/components/input-otp";
import * as React from "react";

export function InputOtpDont1Example(): React.JSX.Element {
  return (
    <Field>
      <FieldLabel htmlFor="input-otp-dont-1">Verification code</FieldLabel>
      <InputOTP id="input-otp-dont-1" maxLength={6} inputMode="text">
        <InputOTPGroup>
          <InputOTPSlot index={0} />
          <InputOTPSlot index={1} />
          <InputOTPSlot index={2} />
          <InputOTPSlot index={3} />
          <InputOTPSlot index={4} />
          <InputOTPSlot index={5} />
        </InputOTPGroup>
      </InputOTP>
    </Field>
  );
}
