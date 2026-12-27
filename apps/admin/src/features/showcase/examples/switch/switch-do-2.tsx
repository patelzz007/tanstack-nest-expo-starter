import { Field, FieldLabel } from "@repo/ui/components/field";
import { Switch } from "@repo/ui/components/switch";
import * as React from "react";

export function SwitchDo2Example(): React.JSX.Element {
  return (
    <Field orientation="horizontal" className="w-64 justify-between">
      <FieldLabel htmlFor="switch-do-2">Notifications</FieldLabel>
      <Switch id="switch-do-2" />
    </Field>
  );
}
