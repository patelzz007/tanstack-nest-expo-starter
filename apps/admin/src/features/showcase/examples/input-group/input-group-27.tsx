import { ButtonGroup, ButtonGroupText } from "@repo/ui/components/button-group";
import { Field } from "@repo/ui/components/field";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@repo/ui/components/input-group";
import { InfoIcon } from "lucide-react";
import * as React from "react";

export function InputGroup27Example(): React.JSX.Element {
  return (
    <Field className="max-w-xs">
      <ButtonGroup>
        <ButtonGroupText>https://</ButtonGroupText>
        <InputGroup>
          <InputGroupInput placeholder="example" />
          <InputGroupAddon align="inline-end">
            <InfoIcon className="size-4 text-muted-foreground" />
          </InputGroupAddon>
        </InputGroup>
        <ButtonGroupText>.com</ButtonGroupText>
      </ButtonGroup>
    </Field>
  );
}
