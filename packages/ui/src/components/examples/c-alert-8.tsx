import type { JSX } from "react"
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@repo/ui/components/alert"
import { CircleAlertIcon } from "lucide-react"

export function Pattern(): JSX.Element {
  return (
    <Alert variant="destructive">
      <CircleAlertIcon
      />
      <AlertTitle>Error! Something went wrong</AlertTitle>
      <AlertDescription>
        Please try again. If the problem persists, contact support.
      </AlertDescription>
    </Alert>
  )
}