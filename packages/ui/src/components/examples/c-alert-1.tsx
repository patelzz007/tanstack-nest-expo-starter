import { Alert, AlertDescription, AlertTitle } from "@repo/ui/components/alert";
import type { JSX } from "react";

export function Pattern(): JSX.Element {
  return (
    <Alert>
      <AlertTitle>Alert!</AlertTitle>
      <AlertDescription>This is an alert with a title and description.</AlertDescription>
    </Alert>
  );
}
