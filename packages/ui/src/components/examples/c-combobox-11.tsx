import type { FormEvent } from "react"
import { toast } from "sonner"

import { Button } from "@repo/ui/components/button"
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@repo/ui/components/combobox"
import { Field, FieldLabel } from "@repo/ui/components/field"

const frameworks = ["Next.js", "SvelteKit", "Nuxt.js", "Remix", "Astro"]

export function Pattern(): React.JSX.Element {
  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    const framework = String(formData.get("framework"))
    toast(`You selected ${framework} as your framework.`)
  }

  return (
    <form
      id="form-with-combobox"
      onSubmit={handleSubmit}
      className="w-full max-w-xs space-y-4"
    >
      <Field>
        <FieldLabel htmlFor="framework">Framework</FieldLabel>
        <Combobox items={frameworks}>
          <ComboboxInput
            id="framework"
            name="framework"
            placeholder="Select a framework"
            required
          />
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
      <Button type="submit" form="form-with-combobox" className="w-full">
        Submit
      </Button>
    </form>
  )
}