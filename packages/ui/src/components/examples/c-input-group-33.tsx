"use client"

import { useState, type JSX } from "react"

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@repo/ui/components/dropdown-menu"
import { Field } from "@repo/ui/components/field"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
  InputGroupText,
  InputGroupTextarea,
} from "@repo/ui/components/input-group"
import { LayersIcon, LockIcon } from "lucide-react"

export function Pattern(): JSX.Element {
  const [visibility, setVisibility] = useState("Personal")

  return (
    <Field className="max-w-3xl">
      <InputGroup className="bg-background h-auto items-start p-3 pl-4 max-sm:flex-wrap">
        <InputGroupAddon className="border-border bg-muted mt-1.5 inline-flex size-8 items-center justify-center rounded-md border p-0">
          <LayersIcon className="text-muted-foreground size-4" />
        </InputGroupAddon>

        <div className="flex flex-1 flex-col pt-2.5 pl-1">
          <InputGroupInput
            placeholder="Enter project name..."
            className="h-10 border-none text-base shadow-none focus-visible:ring-0"
          />
          <InputGroupTextarea
            placeholder="Description as multiple lines of text are supported..."
            className="text-muted-foreground min-h-16 border-none text-sm shadow-none focus-visible:ring-0"
          />
        </div>

        <InputGroupAddon
          align="inline-end"
          className="gap-2 border-none max-sm:w-full max-sm:justify-end"
        >
          <InputGroupText className="text-muted-foreground text-sm whitespace-nowrap">
            Save to
          </InputGroupText>
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <InputGroupButton
                  variant="outline"
                  size="sm"
                  className="h-8 gap-2 font-normal"
                />
              }
            >
              <LockIcon className="size-3.5" />
              {visibility}
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => setVisibility("Personal")}>
                Personal
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => setVisibility("Team")}>
                Team
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => setVisibility("Public")}>
                Public
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          <div className="bg-border mx-1 h-4 w-px self-center max-sm:hidden" />

          <InputGroupButton variant="secondary" size="sm">
            Cancel
          </InputGroupButton>
          <InputGroupButton variant="default" size="sm">
            Save
          </InputGroupButton>
        </InputGroupAddon>
      </InputGroup>
    </Field>
  )
}