import { Field } from "@repo/ui/components/field";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@repo/ui/components/input-group";
import { MicIcon, RadioIcon } from "lucide-react";
import * as React from "react";

export function InputGroup6Example(): React.JSX.Element {
  return (
    <Field className="max-w-xs">
      <InputGroup>
        <InputGroupAddon>
          <MicIcon />
        </InputGroupAddon>
        <InputGroupInput placeholder="Listening..." />
        <InputGroupAddon align="inline-end">
          <RadioIcon className="animate-pulse text-destructive" />
        </InputGroupAddon>
      </InputGroup>
    </Field>
  );
}
