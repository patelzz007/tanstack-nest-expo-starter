"use client";

import { Button } from "@repo/ui/components/button";
import {
  DateSelector,
  DEFAULT_DATE_SELECTOR_I18N,
  formatDateValue,
  type DateSelectorValue,
} from "@repo/ui/components/date-selector";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@repo/ui/components/dialog";
import { CalendarIcon } from "lucide-react";
import { useState } from "react";

export function Pattern(): React.JSX.Element {
  const [value, setValue] = useState<DateSelectorValue | undefined>();
  const [open, setOpen] = useState(false);
  const [internalValue, setInternalValue] = useState<DateSelectorValue | undefined>(value);

  const formattedValue = value ? formatDateValue(value, DEFAULT_DATE_SELECTOR_I18N) : "";
  const displayText = formattedValue || "Select a date";

  // Opening starts the draft from the current value.
  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen) setInternalValue(value);
    setOpen(nextOpen);
  };

  const handleApply = () => {
    setValue(internalValue);
    setOpen(false);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger
        render={
          <Button variant="outline" className="w-56 justify-start">
            <CalendarIcon />
            {displayText}
          </Button>
        }
      />
      <DialogContent className="sm:max-w-lg" showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>Select Due Date</DialogTitle>
        </DialogHeader>

        <DateSelector value={internalValue} onChange={setInternalValue} showInput={true} />

        <DialogFooter>
          <DialogClose render={<Button variant="outline">Cancel</Button>} />
          <Button onClick={handleApply}>Apply</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
