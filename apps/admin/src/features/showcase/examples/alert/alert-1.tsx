import { Alert, AlertDescription, AlertTitle } from "@repo/ui/components/alert";
import * as React from "react";

export function Alert1Example(): React.JSX.Element {
  return (
    <Alert>
      <AlertTitle>Alert!</AlertTitle>
      <AlertDescription>This is an alert with a title and description.</AlertDescription>
    </Alert>
  );
}
