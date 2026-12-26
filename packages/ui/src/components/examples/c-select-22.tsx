import { Field } from "@repo/ui/components/field";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@repo/ui/components/select";
import { cn } from "cn";
import { XIcon, ChevronsUpDownIcon } from "lucide-react";
import { type JSX, useRef, useState } from "react";

const items = [
  { label: "Select an option", value: null },
  { label: "Apple", value: "apple" },
  { label: "Banana", value: "banana" },
  { label: "Blueberry", value: "blueberry" },
  { label: "Grapes", value: "grapes" },
  { label: "Pineapple", value: "pineapple" },
  { label: "Strawberry", value: "strawberry" },
];

export function Pattern(): JSX.Element {
  const [value, setValue] = useState<string | null>(null);

  const triggerRef = useRef<HTMLButtonElement>(null);

  const handleClear = (): void => {
    setValue(null);
    // The clear button goes away with the value, so focus returns to the select.
    triggerRef.current?.focus();
  };

  return (
    <Field className="max-w-xs">
      <div className="relative w-[200px]!">
        <Select value={value} onValueChange={setValue} items={items}>
          <SelectTrigger ref={triggerRef} className={cn("w-full [&>svg:last-child]:hidden!", value && "pr-8")} aria-label="Fruit">
            <SelectValue />
            {value ? null : <ChevronsUpDownIcon className="size-4 text-muted-foreground" />}
          </SelectTrigger>
          {value ? (
            // Beside the trigger, not inside it: a button cannot hold another control.
            <button
              type="button"
              onClick={handleClear}
              className="absolute end-2.5 top-1/2 flex size-4 -translate-y-1/2 items-center justify-center rounded-sm text-muted-foreground opacity-70 transition-opacity outline-none hover:text-foreground hover:opacity-100 focus-visible:opacity-100 focus-visible:ring-3 focus-visible:ring-ring/50"
              aria-label="Clear selection"
            >
              <XIcon className="size-4" />
            </button>
          ) : null}
          <SelectContent alignItemWithTrigger={false}>
            <SelectGroup>
              {items.slice(1).map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
      </div>
    </Field>
  );
}
