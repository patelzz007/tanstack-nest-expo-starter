import { Field, FieldLabel } from "@repo/ui/components/field";
import { Input } from "@repo/ui/components/input";
import * as React from "react";

export function Input26Example(): React.JSX.Element {
  return (
    <Field className="w-full max-w-xs">
      <FieldLabel htmlFor="subtle-bg">Subtle Background</FieldLabel>
      <Input
        id="subtle-bg"
        className="bg-muted transition-colors duration-300 hover:bg-muted focus-visible:bg-muted"
        placeholder="Enter text..."
      />
    </Field>
  );
}
