import { Field } from "@repo/ui/components/field";
import { InputGroup, InputGroupAddon, InputGroupText, InputGroupTextarea } from "@repo/ui/components/input-group";
import { InfoIcon } from "lucide-react";
import { useState, type JSX } from "react";

export function Pattern(): JSX.Element {
  const [value, setValue] = useState("");
  const maxLength = 140;

  return (
    <Field className="max-w-xs">
      <InputGroup>
        <InputGroupTextarea
          placeholder="Description..."
          value={value}
          onChange={(e) => setValue(e.target.value)}
          maxLength={maxLength}
          className="min-h-16 pb-12"
        />
        <InputGroupAddon align="block-end">
          <InputGroupText className="text-xs text-muted-foreground">
            {value.length}/{maxLength} characters
          </InputGroupText>
          <InfoIcon className="ml-auto text-muted-foreground" />
        </InputGroupAddon>
      </InputGroup>
    </Field>
  );
}
