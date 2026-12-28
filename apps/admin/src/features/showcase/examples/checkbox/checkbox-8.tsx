import { Checkbox } from "@repo/ui/components/checkbox";
import { Field, FieldLabel } from "@repo/ui/components/field";
import * as React from "react";

export function Checkbox8Example(): React.JSX.Element {
  return (
    <Field className="w-auto">
      <FieldLabel>Notification Settings</FieldLabel>
      <Field orientation="horizontal">
        <Checkbox id="group-1" defaultChecked />
        <FieldLabel htmlFor="group-1">Email notifications</FieldLabel>
      </Field>
      <Field orientation="horizontal">
        <Checkbox id="group-2" />
        <FieldLabel htmlFor="group-2">SMS notifications</FieldLabel>
      </Field>
      <Field orientation="horizontal">
        <Checkbox id="group-3" defaultChecked />
        <FieldLabel htmlFor="group-3">Push notifications</FieldLabel>
      </Field>
    </Field>
  );
}
