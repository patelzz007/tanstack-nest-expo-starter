import { Field, FieldLabel } from "@repo/ui/components/field";
import { Input } from "@repo/ui/components/input";
import * as React from "react";

export function ComboboxDont3Example(): React.JSX.Element {
  return (
    <Field className="w-full max-w-xs">
      <FieldLabel htmlFor="combobox-dont-3">Reviewers</FieldLabel>
      <Input
        id="combobox-dont-3"
        readOnly
        className="truncate"
        value="Ada Lovelace, Grace Hopper, Alan Turing, Katherine Johnson, Margaret Hamilton"
      />
    </Field>
  );
}
