import { Alert, AlertDescription, AlertTitle } from "@repo/ui/components/alert";
import { CircleAlertIcon } from "lucide-react";
import type { JSX } from "react";

export function Pattern(): JSX.Element {
  return (
    <Alert variant="invert">
      <CircleAlertIcon className="text-success" />
      <AlertTitle>Notification! All good</AlertTitle>
      <AlertDescription>This is a notification alert with a title and description.</AlertDescription>
    </Alert>
  );
}
