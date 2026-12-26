"use client";

import { Combobox as ComboboxPrimitive } from "@base-ui/react";
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@repo/ui/components/combobox";
import { Field } from "@repo/ui/components/field";
import { ChevronsUpDownIcon } from "lucide-react";
import { useState } from "react";

const frameworks = ["Next.js", "SvelteKit", "Nuxt.js", "Remix", "Astro"];

export function Pattern(): React.JSX.Element {
  const [value, setValue] = useState<string | null>(null);

  return (
    <Field className="max-w-xs">
      <Combobox value={value} onValueChange={setValue} items={frameworks}>
        <ComboboxInput placeholder="Select framework" showTrigger={false} showClear={true}>
          {!value && (
            <ComboboxPrimitive.Trigger data-slot="combobox-trigger" aria-label="Toggle options">
              <ChevronsUpDownIcon className="pointer-events-none size-4 text-muted-foreground" />
            </ComboboxPrimitive.Trigger>
          )}
        </ComboboxInput>
        <ComboboxContent>
          <ComboboxEmpty>No items found.</ComboboxEmpty>
          <ComboboxList>
            {(item) => (
              <ComboboxItem key={item} value={item}>
                {item}
              </ComboboxItem>
            )}
          </ComboboxList>
        </ComboboxContent>
      </Combobox>
    </Field>
  );
}
