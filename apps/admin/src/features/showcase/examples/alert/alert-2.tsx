import { Alert, AlertDescription, AlertTitle } from "@repo/ui/components/alert";
import { CircleCheckIcon } from "lucide-react";
import * as React from "react";

export function Alert2Example(): React.JSX.Element {
  return (
    <Alert>
      <CircleCheckIcon />
      <AlertTitle>Alert!</AlertTitle>
      <AlertDescription>This is an alert with icon, title and description.</AlertDescription>
    </Alert>
  );
}
