import type { JSX } from "react"
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@repo/ui/components/alert"
import { AlertTriangleIcon } from "lucide-react"

export function Pattern(): JSX.Element {
  return (
    <Alert variant="warning">
      <AlertTriangleIcon
      />
      <AlertTitle>Warning! Something is wrong</AlertTitle>
      <AlertDescription>
        Please check your settings. If the problem persists, contact support.
      </AlertDescription>
    </Alert>
  )
}