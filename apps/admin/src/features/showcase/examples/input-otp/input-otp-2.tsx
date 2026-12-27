import { Field, FieldLabel } from "@repo/ui/components/field";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@repo/ui/components/input-otp";
import * as React from "react";

import { OTP_DIGITS_ONLY_PATTERN } from "@/features/showcase/examples/input-otp/input-otp-patterns";

export function InputOtp2Example(): React.JSX.Element {
  return (
    <div className="flex items-center justify-center">
      <Field>
        <FieldLabel htmlFor="digits-only">Digits Only</FieldLabel>
        <InputOTP id="digits-only" maxLength={6} pattern={OTP_DIGITS_ONLY_PATTERN}>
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
    </div>
  );
}
