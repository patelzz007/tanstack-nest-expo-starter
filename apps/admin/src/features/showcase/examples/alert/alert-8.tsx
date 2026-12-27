import { Alert, AlertDescription, AlertTitle } from "@repo/ui/components/alert";
import { CircleAlertIcon } from "lucide-react";
import * as React from "react";

export function Alert8Example(): React.JSX.Element {
  return (
    <Alert variant="destructive">
      <CircleAlertIcon />
      <AlertTitle>Error! Something went wrong</AlertTitle>
      <AlertDescription>Please try again. If the problem persists, contact support.</AlertDescription>
    </Alert>
  );
}
