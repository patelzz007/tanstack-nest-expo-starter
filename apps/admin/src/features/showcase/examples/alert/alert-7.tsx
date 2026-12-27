import { Alert, AlertDescription, AlertTitle } from "@repo/ui/components/alert";
import { AlertTriangleIcon } from "lucide-react";
import * as React from "react";

export function Alert7Example(): React.JSX.Element {
  return (
    <Alert variant="warning">
      <AlertTriangleIcon />
      <AlertTitle>Warning! Something is wrong</AlertTitle>
      <AlertDescription>Please check your settings. If the problem persists, contact support.</AlertDescription>
    </Alert>
  );
}
