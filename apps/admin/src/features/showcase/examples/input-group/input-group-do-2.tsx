import { Field, FieldLabel } from "@repo/ui/components/field";
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@repo/ui/components/input-group";
import { XIcon } from "lucide-react";
import * as React from "react";

export function InputGroupDo2Example(): React.JSX.Element {
  return (
    <Field className="w-full max-w-xs">
      <FieldLabel htmlFor="input-group-do-2-search">Search</FieldLabel>
      <InputGroup>
        <InputGroupInput id="input-group-do-2-search" defaultValue="invoices" />
        <InputGroupAddon align="inline-end">
          <InputGroupButton size="icon-xs" aria-label="Clear search">
            <XIcon aria-hidden="true" />
          </InputGroupButton>
        </InputGroupAddon>
      </InputGroup>
    </Field>
  );
}
