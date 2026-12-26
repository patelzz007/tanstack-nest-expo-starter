import type { ReactElement } from "react"
import {
  RiFacebookFill,
  RiGithubFill,
  RiGoogleFill,
  RiInstagramFill,
  RiLinkedinFill,
  RiTwitterXFill,
} from "@remixicon/react"

import { Button } from "@repo/ui/components/button"

export function Pattern(): ReactElement {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button variant="outline" size="icon" aria-label="Sign in with Google">
        <RiGoogleFill aria-hidden="true" />
      </Button>
      <Button variant="outline" size="icon" aria-label="Sign in with Facebook">
        <RiFacebookFill aria-hidden="true" />
      </Button>
      <Button variant="outline" size="icon" aria-label="Sign in with X">
        <RiTwitterXFill aria-hidden="true" />
      </Button>
      <Button variant="outline" size="icon" aria-label="Sign in with GitHub">
        <RiGithubFill aria-hidden="true" />
      </Button>
      <Button variant="outline" size="icon" aria-label="Sign in with LinkedIn">
        <RiLinkedinFill aria-hidden="true" />
      </Button>
      <Button variant="outline" size="icon" aria-label="Sign in with Instagram">
        <RiInstagramFill aria-hidden="true" />
      </Button>
    </div>
  )
}