import { Button } from "@repo/ui/components/button";
import { Field, FieldLabel } from "@repo/ui/components/field";
import { Switch } from "@repo/ui/components/switch";
import * as React from "react";

export function SwitchDont1Example(): React.JSX.Element {
  return (
    <form className="flex w-64 flex-col gap-3">
      <Field orientation="horizontal" className="justify-between">
        <FieldLabel htmlFor="switch-dont-1">Newsletter</FieldLabel>
        <Switch id="switch-dont-1" defaultChecked />
      </Field>
      <Button type="button" size="sm" className="self-start">
        Save
      </Button>
    </form>
  );
}
