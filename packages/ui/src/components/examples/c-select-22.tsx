import { Field } from "@repo/ui/components/field";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@repo/ui/components/select";
import { XIcon, ChevronsUpDownIcon } from "lucide-react";
import { type JSX, useState } from "react";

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

  const handleClear = (e: React.MouseEvent) => {
    e.stopPropagation();
    setValue(null);
  };

  return (
    <Field className="max-w-xs">
      <Select value={value} onValueChange={setValue} items={items}>
        <SelectTrigger className="w-[200px] [&>svg:last-child]:hidden!" aria-label="Fruit">
          <SelectValue />
          {value ? (
            <div
              role="button"
              // The trigger opens on mouse down, before a click could be stopped.
              onMouseDown={(event) => event.stopPropagation()}
              onClick={handleClear}
              className="flex size-4 items-center justify-center rounded-sm text-muted-foreground opacity-70 transition-opacity hover:text-foreground hover:opacity-100 focus:outline-none"
              aria-label="Clear selection"
            >
              <XIcon className="size-4" />
              <span className="sr-only">Clear selection</span>
            </div>
          ) : (
            <ChevronsUpDownIcon className="size-4 text-muted-foreground" />
          )}
        </SelectTrigger>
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
    </Field>
  );
}
