"use client";

import { Field } from "@repo/ui/components/field";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@repo/ui/components/select";
import type { JSX } from "react";

const fonts = [
  { value: "sans", label: "Inter", className: "font-sans" },
  { value: "mono", label: "Mono", className: "font-mono" },
  { value: "serif", label: "Serif", className: "font-serif" },
];

export function Pattern(): JSX.Element {
  return (
    <Field className="max-w-xs">
      <Select defaultValue={fonts.at(0)} items={fonts.map((option) => ({ value: option, label: option.label }))}>
        <SelectTrigger className="w-[200px]" aria-label="Font family">
          <SelectValue>{(item: (typeof fonts)[number]) => <span className={item?.className}>{item?.label}</span>}</SelectValue>
        </SelectTrigger>
        <SelectContent alignItemWithTrigger={false}>
          <SelectGroup>
            {fonts.map((font) => (
              <SelectItem key={font.value} value={font}>
                <span className={font.className}>{font.label}</span>
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
    </Field>
  );
}
