import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import * as React from "react";

export function Button45Example(): React.JSX.Element {
  return (
    <Button variant="outline" className="gap-2" aria-label="Messages (12)">
      Messages
      <Badge variant="destructive-outline" size="sm" aria-hidden="true">
        12
      </Badge>
    </Button>
  );
}
