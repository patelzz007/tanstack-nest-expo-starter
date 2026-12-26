"use client";

import { Field } from "@repo/ui/components/field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@repo/ui/components/select";
import { cn } from "cn";
import { XIcon } from "lucide-react";
import { type JSX, useRef, useState } from "react";

const frameworks = [
  { label: "Select framework", value: null },
  { value: "next", label: "Next.js" },
  { value: "svelte", label: "SvelteKit" },
  { value: "nuxt", label: "Nuxt.js" },
  { value: "remix", label: "Remix" },
  { value: "astro", label: "Astro" },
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
      <div className="relative">
        <Select value={value} onValueChange={setValue} items={frameworks}>
          <SelectTrigger
            ref={triggerRef}
            className={cn("w-full", value && "pr-8 [&>svg:last-child]:hidden!")}
            aria-label="Framework"
          >
            <SelectValue />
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
            {frameworks.slice(1).map((framework) => (
              <SelectItem key={framework.value} value={framework.value}>
                {framework.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </Field>
  );
}
