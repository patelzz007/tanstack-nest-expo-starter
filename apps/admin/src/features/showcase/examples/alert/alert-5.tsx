import { Alert, AlertDescription, AlertTitle } from "@repo/ui/components/alert";
import { CircleAlertIcon } from "lucide-react";
import * as React from "react";

export function Alert5Example(): React.JSX.Element {
  return (
    <Alert variant="info">
      <CircleAlertIcon />
      <AlertTitle>Info! Something important</AlertTitle>
      <AlertDescription>This is an important message. Please read it carefully.</AlertDescription>
    </Alert>
  );
}
