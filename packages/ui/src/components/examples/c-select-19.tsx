"use client"

import type { JSX } from "react"

import { Badge, type BadgeProps } from "@repo/ui/components/badge"

import { Field } from "@repo/ui/components/field"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@repo/ui/components/select"

interface Status {
  value: string
  label: string
  variant: BadgeProps["variant"]
}

const statuses: Status[] = [
  { value: "1", label: "In Progress", variant: "warning-outline" },
  { value: "2", label: "Completed", variant: "success-outline" },
  { value: "3", label: "Pending", variant: "info-outline" },
  { value: "4", label: "Cancelled", variant: "primary-outline" },
  { value: "5", label: "Rejected", variant: "destructive-outline" },
]

export function Pattern(): JSX.Element {
  return (
    <Field className="max-w-xs">
      <Select defaultValue={statuses.at(2)} items={statuses}>
        <SelectTrigger className="w-[200px]" aria-label="Status">
          <span className="flex items-center gap-2">
            Status:
            <SelectValue>
              {(item: Status) => (
                <Badge variant={item?.variant}>
                  {item?.label}
                </Badge>
              )}
            </SelectValue>
          </span>
        </SelectTrigger>
        <SelectContent alignItemWithTrigger={false}>
          {statuses.map((status) => (
            <SelectItem key={status.value} value={status}>
              <Badge variant={status.variant}>
                {status.label}
              </Badge>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  )
}