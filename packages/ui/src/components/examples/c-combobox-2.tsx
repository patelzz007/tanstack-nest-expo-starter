"use client";

import { Combobox, ComboboxInput } from "@repo/ui/components/combobox";
import { Field } from "@repo/ui/components/field";

const frameworks = ["Next.js", "SvelteKit", "Nuxt.js", "Remix", "Astro"];

export function Pattern(): React.JSX.Element {
  return (
    <Field className="max-w-xs">
      <Combobox items={frameworks}>
        <ComboboxInput placeholder="Select a framework" disabled />
      </Combobox>
    </Field>
  );
}
