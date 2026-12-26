import { useState } from "react"

import { Button } from "@repo/ui/components/button"
import { ButtonGroup } from "@repo/ui/components/button-group"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@repo/ui/components/dropdown-menu"
import { Code2Icon, ChevronDownIcon } from "lucide-react"

const defaultService = "Resend API"
const defaultEnvironment = "Production"
const defaultVersion = "v2"
const services = [defaultService, "Stripe API", "GitHub API"]
const environments = [defaultEnvironment, "Staging", "Development"]
const versions = [defaultVersion, "v1", "beta"]

export function Pattern(): React.JSX.Element {
  const [service, setService] = useState(defaultService)
  const [environment, setEnvironment] = useState(defaultEnvironment)
  const [version, setVersion] = useState(defaultVersion)

  return (
    <ButtonGroup>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant="outline"
              size="sm"
              className="h-7 gap-1.5 text-xs font-normal"
              aria-label="Select API service"
            />
          }
        >
          <Code2Icon className="size-3.5 opacity-60" aria-hidden="true" />
          {service}
          <ChevronDownIcon className="size-3 opacity-60" aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-40">
          <DropdownMenuGroup>
            {services.map((item) => (
              <DropdownMenuItem key={item} onClick={() => setService(item)}>
                {item}
              </DropdownMenuItem>
            ))}
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>

      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant="outline"
              size="sm"
              className="text-muted-foreground h-7 gap-1 text-xs font-normal"
              aria-label="Select environment"
            />
          }
        >
          {environment}
          <ChevronDownIcon className="size-3 opacity-60" aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-36">
          <DropdownMenuGroup>
            {environments.map((item) => (
              <DropdownMenuItem key={item} onClick={() => setEnvironment(item)}>
                {item}
              </DropdownMenuItem>
            ))}
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>

      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant="outline"
              size="sm"
              className="text-muted-foreground h-7 gap-1 font-mono text-xs"
              aria-label="Select API version"
            />
          }
        >
          {version}
          <ChevronDownIcon className="size-3 opacity-60" aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-24">
          <DropdownMenuGroup>
            {versions.map((item) => (
              <DropdownMenuItem key={item} onClick={() => setVersion(item)}>
                <span className="font-mono">{item}</span>
              </DropdownMenuItem>
            ))}
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </ButtonGroup>
  )
}