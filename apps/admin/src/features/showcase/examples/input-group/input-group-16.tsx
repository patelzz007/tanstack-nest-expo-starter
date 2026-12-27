import { Field } from "@repo/ui/components/field";
import { InputGroup, InputGroupAddon, InputGroupInput, InputGroupText } from "@repo/ui/components/input-group";
import { InfoIcon } from "lucide-react";
import * as React from "react";

export function InputGroup16Example(): React.JSX.Element {
  return (
    <Field className="w-full max-w-xs">
      <InputGroup className="h-auto">
        <InputGroupInput placeholder="First name" />
        <InputGroupAddon align="block-start">
          <InputGroupText className="font-medium">User Profile</InputGroupText>
          <InfoIcon className="ml-auto" />
        </InputGroupAddon>
      </InputGroup>
    </Field>
  );
}
