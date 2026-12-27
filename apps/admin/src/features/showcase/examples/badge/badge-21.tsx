import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import { XIcon } from "lucide-react";
import * as React from "react";

export function Badge21Example(): React.JSX.Element {
  return (
    <Badge variant="outline" className="gap-0.5">
      Badge
      <Button variant="ghost" size="icon" className="size-3 hover:bg-transparent">
        <XIcon />
      </Button>
    </Badge>
  );
}
