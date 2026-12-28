import { Button } from "@repo/ui/components/button";
import { LogOutIcon } from "lucide-react";
import * as React from "react";

export function Button21Example(): React.JSX.Element {
  return (
    <Button variant="ghost">
      Logout
      <LogOutIcon aria-hidden="true" />
    </Button>
  );
}
