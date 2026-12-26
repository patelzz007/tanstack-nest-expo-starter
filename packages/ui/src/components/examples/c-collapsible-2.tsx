import { Button } from "@repo/ui/components/button"
import { Card } from "@repo/ui/components/card"
import { Checkbox } from "@repo/ui/components/checkbox"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@repo/ui/components/collapsible"
import {
  Field,
  FieldGroup,
  FieldLabel,
  FieldTitle,
} from "@repo/ui/components/field"
import { ChevronRightIcon } from "lucide-react"

const settings = [
  { id: "push", label: "Push notifications", defaultChecked: true },
  { id: "email", label: "Email notifications", defaultChecked: false },
  { id: "sms", label: "SMS notifications", defaultChecked: false },
]

export function Pattern(): React.JSX.Element {
  return (
    <div className="h-40 w-full max-w-xs">
      <Collapsible className="flex flex-col gap-2" defaultOpen>
        <CollapsibleTrigger
          render={
            <Button
              variant="outline"
              className="bg-background! w-full justify-start"
            />
          }
        >
          <ChevronRightIcon aria-hidden="true" className="size-4 group-aria-expanded/button:rotate-90" />
          <span className="sr-only">Toggle notification settings</span>
          Notification settings
        </CollapsibleTrigger>

        <CollapsibleContent>
          <Card className="p-0">
            <FieldGroup className="gap-0 divide-y">
              {settings.map((item) => (
                <Field key={item.id}>
                  <FieldLabel className="px-3 py-2">
                    <Checkbox defaultChecked={item.defaultChecked} />
                    <FieldTitle>{item.label}</FieldTitle>
                  </FieldLabel>
                </Field>
              ))}
            </FieldGroup>
          </Card>
        </CollapsibleContent>
      </Collapsible>
    </div>
  )
}