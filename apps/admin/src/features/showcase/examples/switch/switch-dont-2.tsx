import { Field, FieldLabel } from "@repo/ui/components/field";
import { Switch } from "@repo/ui/components/switch";
import * as React from "react";

export function SwitchDont2Example(): React.JSX.Element {
  return (
    <Field orientation="horizontal" className="w-64 justify-between">
      <FieldLabel htmlFor="switch-dont-2">Notifications on</FieldLabel>
      <Switch id="switch-dont-2" />
    </Field>
  );
}
