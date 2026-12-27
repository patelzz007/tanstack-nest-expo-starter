import { Field } from "@repo/ui/components/field";
import { Input } from "@repo/ui/components/input";
import { Label } from "@repo/ui/components/label";
import type { JSX } from "react";

export function Pattern(): JSX.Element {
  return (
    <Field className="w-full max-w-xs">
      <Label htmlFor="label-status" className="gap-1.5">
        Server Status
        <span className="relative flex size-2">
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-green-400 opacity-75" />
          <span className="relative inline-flex size-2 rounded-full bg-green-500" />
        </span>
      </Label>
      <Input id="label-status" defaultValue="Online" disabled />
    </Field>
  );
}
