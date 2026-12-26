import type { JSX } from "react"
import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertTitle,
} from "@repo/ui/components/alert"

import { Button } from "@repo/ui/components/button"
import { ShieldCheckIcon } from "lucide-react"

export function Pattern(): JSX.Element {
  return (
    <Alert>
      <ShieldCheckIcon
      />
      <AlertTitle>Security Update</AlertTitle>
      <AlertDescription>Update your password and enable 2FA.</AlertDescription>
      <AlertAction>
        <Button variant="outline" size="xs">
          Dismiss
        </Button>
        <Button size="xs">Update</Button>
      </AlertAction>
    </Alert>
  )
}