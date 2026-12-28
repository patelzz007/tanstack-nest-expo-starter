import { Alert, AlertTitle } from "@repo/ui/components/alert";
import * as React from "react";

export function AlertDont1Example(): React.JSX.Element {
  return (
    <Alert variant="destructive" className="max-w-md">
      <AlertTitle>Error 402</AlertTitle>
    </Alert>
  );
}
