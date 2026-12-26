import type { JSX } from "react"
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@repo/ui/components/alert"
import { CircleCheckIcon } from "lucide-react"

export function Pattern(): JSX.Element {
  return (
    <Alert>
      <CircleCheckIcon
      />
      <AlertTitle>Alert!</AlertTitle>
      <AlertDescription>
        This is an alert with icon, title and description.
      </AlertDescription>
    </Alert>
  )
}