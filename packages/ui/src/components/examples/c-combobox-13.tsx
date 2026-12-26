import { Fragment } from "react"

import {
  Combobox,
  ComboboxChip,
  ComboboxChips,
  ComboboxChipsInput,
  ComboboxValue,
  useComboboxAnchor,
} from "@repo/ui/components/combobox"
import { Field } from "@repo/ui/components/field"

const frameworks = ["Next.js", "SvelteKit", "Nuxt.js", "Remix", "Astro"]
const [firstFramework, secondFramework] = frameworks

export function Pattern(): React.JSX.Element {
  const anchor = useComboboxAnchor()

  return (
    <Field className="max-w-xs">
      <Combobox
        multiple
        autoHighlight
        items={frameworks}
        defaultValue={[firstFramework, secondFramework]}
        disabled
      >
        <ComboboxChips ref={anchor}>
          <ComboboxValue>
            {(values) => (
              <Fragment>
                {values.map((value: string) => (
                  <ComboboxChip key={value}>{value}</ComboboxChip>
                ))}
                <ComboboxChipsInput placeholder="Select frameworks..." />
              </Fragment>
            )}
          </ComboboxValue>
        </ComboboxChips>
      </Combobox>
    </Field>
  )
}