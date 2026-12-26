"use client"

import { Fragment } from "react"

import {
  Combobox,
  ComboboxChip,
  ComboboxChips,
  ComboboxChipsInput,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxItem,
  ComboboxList,
  ComboboxValue,
  useComboboxAnchor,
} from "@repo/ui/components/combobox"
import { Field, FieldError, FieldLabel } from "@repo/ui/components/field"

const frameworks = ["Next.js", "SvelteKit", "Nuxt.js", "Remix", "Astro"]
const [firstFramework, secondFramework] = frameworks

export function Pattern(): React.JSX.Element {
  const anchor = useComboboxAnchor()

  return (
    <Field className="max-w-xs" data-invalid>
      <FieldLabel htmlFor="combobox-multiple-invalid">Frameworks</FieldLabel>
      <Combobox
        multiple
        autoHighlight
        items={frameworks}
        defaultValue={[firstFramework, secondFramework]}
      >
        <ComboboxChips ref={anchor}>
          <ComboboxValue>
            {(values) => (
              <Fragment>
                {values.map((value: string) => (
                  <ComboboxChip key={value} showRemove={true}>
                    {value}
                  </ComboboxChip>
                ))}
                <ComboboxChipsInput
                  id="combobox-multiple-invalid"
                  placeholder="Select frameworks..."
                  aria-invalid
                />
              </Fragment>
            )}
          </ComboboxValue>
        </ComboboxChips>
        <ComboboxContent anchor={anchor}>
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
      <FieldError errors={[{ message: "This field is required." }]} />
    </Field>
  )
}