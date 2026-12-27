import { Field, FieldDescription, FieldLabel } from "@repo/ui/components/field";
import { Input } from "@repo/ui/components/input";
import { Tooltip, TooltipContent, TooltipTrigger } from "@repo/ui/components/tooltip";
import { HelpCircleIcon } from "lucide-react";
import * as React from "react";

export function Input16Example(): React.JSX.Element {
  return (
    <Field className="max-w-xs">
      <div className="flex items-center gap-2">
        <FieldLabel htmlFor="username">Username</FieldLabel>
        <Tooltip>
          <TooltipTrigger className="inline-flex items-center">
            <HelpCircleIcon className="size-3.5 text-muted-foreground" />
          </TooltipTrigger>
          <TooltipContent>Your unique identifier on the platform.</TooltipContent>
        </Tooltip>
      </div>
      <Input id="username" placeholder="johndoe" />
      <FieldDescription>Your unique identifier on the platform.</FieldDescription>
    </Field>
  );
}
