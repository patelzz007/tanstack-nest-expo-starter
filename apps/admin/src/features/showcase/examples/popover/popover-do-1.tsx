import { Button } from "@repo/ui/components/button";
import { Field, FieldLabel } from "@repo/ui/components/field";
import { Input } from "@repo/ui/components/input";
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@repo/ui/components/popover";
import * as React from "react";

export function PopoverDo1Example(): React.JSX.Element {
  return (
    <Popover>
      <PopoverTrigger render={<Button variant="outline" />}>Dimensions</PopoverTrigger>
      <PopoverContent align="start" className="flex w-72 flex-col gap-3">
        <PopoverHeader>
          <PopoverTitle>Dimensions</PopoverTitle>
          <PopoverDescription>Set the layer&apos;s size.</PopoverDescription>
        </PopoverHeader>
        <div className="grid grid-cols-2 gap-2">
          <Field>
            <FieldLabel htmlFor="popover-do-1-width">Width</FieldLabel>
            <Input id="popover-do-1-width" defaultValue="320" />
          </Field>
          <Field>
            <FieldLabel htmlFor="popover-do-1-height">Height</FieldLabel>
            <Input id="popover-do-1-height" defaultValue="180" />
          </Field>
        </div>
      </PopoverContent>
    </Popover>
  );
}
