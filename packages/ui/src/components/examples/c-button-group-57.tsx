"use client"

import { useState } from "react"

import { cn } from "cn"
import { Button } from "@repo/ui/components/button"
import {
  ButtonGroup,
  ButtonGroupSeparator,
} from "@repo/ui/components/button-group"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@repo/ui/components/dropdown-menu"
import { MessageSquareIcon, ShieldCheckIcon, ZapIcon, ChevronDownIcon } from "lucide-react"

type ModeId = "assist" | "review" | "auto"

interface Mode {
  id: ModeId
  label: string
  icon: React.JSX.Element
}

const modes: Mode[] = [
  {
    id: "assist",
    label: "Assist",
    icon: (
      <MessageSquareIcon className="size-3.5 opacity-60" aria-hidden="true" />
    ),
  },
  {
    id: "review",
    label: "Review",
    icon: (
      <ShieldCheckIcon className="size-3.5 opacity-60" aria-hidden="true" />
    ),
  },
  {
    id: "auto",
    label: "Auto",
    icon: (
      <ZapIcon className="size-3.5 opacity-60" aria-hidden="true" />
    ),
  },
]

const defaultLimit = "10k credits"
const limits = ["2k credits", defaultLimit, "Unlimited"]

export function Pattern(): React.JSX.Element {
  const [active, setActive] = useState<ModeId>("review")
  const [limit, setLimit] = useState(defaultLimit)

  return (
    <ButtonGroup>
      {modes.map((mode) => (
        <Button
          key={mode.id}
          variant="outline"
          size="sm"
          className={cn(active === mode.id && "bg-muted")}
          onClick={() => setActive(mode.id)}
        >
          {mode.icon}
          {mode.label}
        </Button>
      ))}
      <ButtonGroupSeparator />
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5 text-xs"
              aria-label="Select credit cap"
            />
          }
        >
          {limit}
          <ChevronDownIcon className="size-3 opacity-60" aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-32">
          <DropdownMenuGroup>
            {limits.map((item) => (
              <DropdownMenuItem key={item} onClick={() => setLimit(item)}>
                {item}
              </DropdownMenuItem>
            ))}
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </ButtonGroup>
  )
}