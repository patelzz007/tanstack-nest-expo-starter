import type { JSX } from "react"
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@repo/ui/components/alert"
import { CircleCheckIcon } from "lucide-react"

export function Pattern(): JSX.Element {
  return (
    <Alert variant="success">
      <CircleCheckIcon
      />
      <AlertTitle>Success! All good</AlertTitle>
      <AlertDescription>
        Everything is working as expected. You can continue with your task.
      </AlertDescription>
    </Alert>
  )
}