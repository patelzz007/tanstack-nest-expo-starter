import { Field } from "@repo/ui/components/field";
import { InputGroup, InputGroupAddon, InputGroupInput, InputGroupText } from "@repo/ui/components/input-group";
import { SearchIcon } from "lucide-react";
import * as React from "react";

export function InputGroup25Example(): React.JSX.Element {
  return (
    <Field className="max-w-xs">
      <InputGroup>
        <InputGroupAddon>
          <SearchIcon className="size-4 text-muted-foreground" />
        </InputGroupAddon>
        <InputGroupInput placeholder="Search logs..." />
        <InputGroupAddon align="inline-end">
          <InputGroupText className="text-xs text-muted-foreground">12 results</InputGroupText>
        </InputGroupAddon>
      </InputGroup>
    </Field>
  );
}
