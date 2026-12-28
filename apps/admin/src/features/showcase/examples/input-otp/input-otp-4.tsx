import { Field, FieldDescription, FieldLabel } from "@repo/ui/components/field";
import { InputOTP, InputOTPGroup, InputOTPSeparator, InputOTPSlot } from "@repo/ui/components/input-otp";
import * as React from "react";

import { OTP_DIGITS_AND_LETTERS_PATTERN } from "@/features/showcase/examples/input-otp/input-otp-patterns";

export function InputOtp4Example(): React.JSX.Element {
  return (
    <div className="flex items-center justify-center">
      <Field>
        <FieldLabel htmlFor="alphanumeric">Alphanumeric OTP</FieldLabel>
        <FieldDescription>Accepts both letters and numbers.</FieldDescription>
        <InputOTP id="alphanumeric" maxLength={6} pattern={OTP_DIGITS_AND_LETTERS_PATTERN}>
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
      </Field>
    </div>
  );
}
