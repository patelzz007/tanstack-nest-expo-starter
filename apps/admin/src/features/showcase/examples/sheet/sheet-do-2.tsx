import { Button } from "@repo/ui/components/button";
import { Checkbox } from "@repo/ui/components/checkbox";
import { Field, FieldLabel } from "@repo/ui/components/field";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@repo/ui/components/sheet";
import * as React from "react";

export function SheetDo2Example(): React.JSX.Element {
  return (
    <Sheet>
      <SheetTrigger render={<Button variant="outline" />}>Filters</SheetTrigger>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>Filter tickets</SheetTitle>
          <SheetDescription>Show only the tickets you need.</SheetDescription>
        </SheetHeader>
        <div className="flex flex-col gap-3 p-4">
          <Field orientation="horizontal">
            <Checkbox id="sheet-do-2-open" defaultChecked />
            <FieldLabel htmlFor="sheet-do-2-open">Open</FieldLabel>
          </Field>
          <Field orientation="horizontal">
            <Checkbox id="sheet-do-2-closed" />
            <FieldLabel htmlFor="sheet-do-2-closed">Closed</FieldLabel>
          </Field>
        </div>
        <SheetFooter>
          <SheetClose render={<Button />}>Apply</SheetClose>
          <SheetClose render={<Button variant="outline" />}>Cancel</SheetClose>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
