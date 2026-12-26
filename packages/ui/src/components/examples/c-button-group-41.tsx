import { useState } from "react"
import { Badge } from "@repo/ui/components/badge"

import { cn } from "cn"
import { Button } from "@repo/ui/components/button"
import { ButtonGroup } from "@repo/ui/components/button-group"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@repo/ui/components/tooltip"
import { ZapIcon, BrainIcon, FlaskConicalIcon } from "lucide-react"

interface Model {
  id: string
  label: string
  badge: string
  tooltip: string
  icon: React.JSX.Element
  badgeVariant: React.ComponentProps<typeof Badge>["variant"]
}

const models: Model[] = [
  {
    id: "gpt4o",
    label: "GPT-4o",
    badge: "Fast",
    badgeVariant: "success-light",
    tooltip: "128k context, fastest response",
    icon: (
      <ZapIcon aria-hidden="true" className="max-sm:hidden" />
    ),
  },
  {
    id: "claude",
    label: "Claude",
    badge: "Pro",
    badgeVariant: "info-light",
    tooltip: "200k context, best for analysis",
    icon: (
      <BrainIcon aria-hidden="true" className="max-sm:hidden" />
    ),
  },
  {
    id: "gemini",
    label: "Gemini",
    badge: "Preview",
    badgeVariant: "warning-light",
    tooltip: "1M context, experimental",
    icon: (
      <FlaskConicalIcon aria-hidden="true" className="max-sm:hidden" />
    ),
  },
]

export function Pattern(): React.JSX.Element {
  const [active, setActive] = useState("claude")

  return (
    <ButtonGroup>
      {models.map((model) => (
        <Tooltip key={model.id}>
          <TooltipTrigger
            render={
              <Button
                variant="outline"
                className={cn(active === model.id ? "bg-muted" : "")}
                onClick={() => setActive(model.id)}
              >
                {model.icon}
                {model.label}
                <Badge variant={model.badgeVariant} size="xs">
                  {model.badge}
                </Badge>
              </Button>
            }
          />
          <TooltipContent>{model.tooltip}</TooltipContent>
        </Tooltip>
      ))}
    </ButtonGroup>
  )
}