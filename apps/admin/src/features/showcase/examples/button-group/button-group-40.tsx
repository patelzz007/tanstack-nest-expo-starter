import { Button } from "@repo/ui/components/button";
import { ButtonGroup } from "@repo/ui/components/button-group";
import { cn } from "@repo/ui/lib/utils";
import * as React from "react";

export function ButtonGroup40Example(): React.JSX.Element {
  return (
    <ButtonGroup orientation="vertical">
      <Button variant="outline" className={cn("justify-start bg-muted")}>
        Dashboard
      </Button>
      <Button variant="outline" className="justify-start">
        Analytics
      </Button>
      <Button variant="outline" className="justify-start">
        Settings
      </Button>
      <Button variant="outline" className="justify-start">
        Help
      </Button>
    </ButtonGroup>
  );
}
