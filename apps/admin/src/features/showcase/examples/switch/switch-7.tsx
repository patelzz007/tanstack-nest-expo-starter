import { Card } from "@repo/ui/components/card";
import { Field, FieldGroup, FieldLabel, FieldTitle } from "@repo/ui/components/field";
import { Separator } from "@repo/ui/components/separator";
import { Switch } from "@repo/ui/components/switch";
import { BellIcon, MailIcon, SmartphoneIcon } from "lucide-react";
import * as React from "react";

export function Switch7Example(): React.JSX.Element {
  return (
    <Card className="w-full max-w-xs p-0">
      <FieldGroup className="gap-0">
        <Field>
          <FieldLabel className="justify-between px-4 py-3">
            <FieldTitle className="flex items-center gap-2">
              <BellIcon aria-hidden="true" className="size-4 opacity-60" />
              Push notifications
            </FieldTitle>
            <Switch defaultChecked />
          </FieldLabel>
        </Field>
        <Separator />
        <Field>
          <FieldLabel className="justify-between px-4 py-3">
            <FieldTitle className="flex items-center gap-2">
              <MailIcon aria-hidden="true" className="size-4 opacity-60" />
              Email notifications
            </FieldTitle>
            <Switch />
          </FieldLabel>
        </Field>
        <Separator />
        <Field>
          <FieldLabel className="justify-between px-4 py-3">
            <FieldTitle className="flex items-center gap-2">
              <SmartphoneIcon aria-hidden="true" className="size-4 opacity-60" />
              SMS notifications
            </FieldTitle>
            <Switch />
          </FieldLabel>
        </Field>
      </FieldGroup>
    </Card>
  );
}
