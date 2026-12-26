import type { JSX } from "react"
import { Badge } from "@repo/ui/components/badge"

import { Field } from "@repo/ui/components/field"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@repo/ui/components/select"

type Priority = {
  value: string
  label: string
  variant: "outline" | "destructive" | "warning" | "warning-light" | "info"
}

const priorities: Priority[] = [
  { value: "none", label: "No Priority", variant: "outline" },
  { value: "urgent", label: "Urgent", variant: "destructive" },
  { value: "high", label: "High", variant: "warning" },
  { value: "medium", label: "Medium", variant: "warning-light" },
  { value: "low", label: "Low", variant: "info" },
]

export function Pattern(): JSX.Element {
  return (
    <Field className="max-w-xs">
      <Select defaultValue={priorities.at(0)} items={priorities}>
        <SelectTrigger className="w-[200px]" aria-label="Priority">
          <SelectValue>
            {(item: (typeof priorities)[number]) => (
              <span className="flex items-center gap-2">
                {item ? (
                  <Badge variant={item.variant} size="sm">
                    {item.label}
                  </Badge>
                ) : null}
              </span>
            )}
          </SelectValue>
        </SelectTrigger>
        <SelectContent alignItemWithTrigger={false}>
          <SelectGroup>
            {priorities.map((priority) => (
              <SelectItem key={priority.value} value={priority}>
                <span className="flex items-center gap-2">
                  <Badge variant={priority.variant} size="sm">
                    {priority.label}
                  </Badge>
                </span>
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
    </Field>
  )
}