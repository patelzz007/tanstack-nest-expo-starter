import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@repo/ui/components/alert"
import { AlertTriangleIcon } from "lucide-react"

export function Pattern() {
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