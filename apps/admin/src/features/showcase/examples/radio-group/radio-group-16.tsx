import { Field, FieldLabel } from "@repo/ui/components/field";
import { RadioGroup, RadioGroupItem } from "@repo/ui/components/radio-group";
import * as React from "react";

export function RadioGroup16Example(): React.JSX.Element {
  return (
    <RadioGroup defaultValue="viewer" className="mx-auto flex w-auto flex-wrap items-center gap-6">
      <Field orientation="horizontal" className="w-auto">
        <RadioGroupItem value="admin" id="role-admin" />
        <FieldLabel htmlFor="role-admin" className="cursor-pointer">
          Admin
        </FieldLabel>
      </Field>
      <Field orientation="horizontal" className="w-auto">
        <RadioGroupItem value="editor" id="role-editor" />
        <FieldLabel htmlFor="role-editor" className="cursor-pointer">
          Editor
        </FieldLabel>
      </Field>
      <Field orientation="horizontal" className="w-auto">
        <RadioGroupItem value="viewer" id="role-viewer" />
        <FieldLabel htmlFor="role-viewer" className="cursor-pointer">
          Viewer
        </FieldLabel>
      </Field>
    </RadioGroup>
  );
}
