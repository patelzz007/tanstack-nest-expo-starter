import { Field, FieldDescription } from "@repo/ui/components/field";
import { Input } from "@repo/ui/components/input";
import { Label } from "@repo/ui/components/label";
import * as React from "react";

export function Label10Example(): React.JSX.Element {
  return (
    <Field className="w-full max-w-xs">
      <div className="flex flex-col gap-1">
        <Label htmlFor="label-helper">API Key</Label>
        <FieldDescription>Your secret key for API authentication</FieldDescription>
      </div>
      <Input id="label-helper" placeholder="sk_live_..." className="font-mono" />
    </Field>
  );
}
