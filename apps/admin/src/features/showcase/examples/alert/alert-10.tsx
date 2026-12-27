import { Alert, AlertAction, AlertTitle } from "@repo/ui/components/alert";
import { Button } from "@repo/ui/components/button";
import { ShieldCheckIcon } from "lucide-react";
import * as React from "react";

export function Alert10Example(): React.JSX.Element {
  return (
    <Alert>
      <ShieldCheckIcon />
      <AlertTitle>Update your password and enable 2FA.</AlertTitle>
      <AlertAction>
        <Button variant="outline" size="xs">
          Dismiss
        </Button>
        <Button size="xs">Update</Button>
      </AlertAction>
    </Alert>
  );
}
