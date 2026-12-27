import { Alert, AlertAction, AlertDescription } from "@repo/ui/components/alert";
import { Button } from "@repo/ui/components/button";
import { ShieldCheckIcon } from "lucide-react";
import * as React from "react";

export function Alert11Example(): React.JSX.Element {
  return (
    <Alert>
      <ShieldCheckIcon />
      <AlertDescription>Update your password and enable 2FA.</AlertDescription>
      <AlertAction>
        <Button variant="outline" size="xs">
          Dismiss
        </Button>
        <Button size="xs">Update</Button>
      </AlertAction>
    </Alert>
  );
}
