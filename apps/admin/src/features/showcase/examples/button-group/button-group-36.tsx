import { Button } from "@repo/ui/components/button";
import { ButtonGroup } from "@repo/ui/components/button-group";
import { cn } from "@repo/ui/lib/utils";
import { LayoutGridIcon, ListIcon, TableIcon } from "lucide-react";
import * as React from "react";

export function ButtonGroup36Example(): React.JSX.Element {
  return (
    <ButtonGroup>
      <Button variant="outline" size="icon" className={cn("bg-muted")} aria-label="List view">
        <ListIcon aria-hidden="true" />
      </Button>
      <Button variant="outline" size="icon" aria-label="Grid view">
        <LayoutGridIcon aria-hidden="true" />
      </Button>
      <Button variant="outline" size="icon" aria-label="Table view">
        <TableIcon aria-hidden="true" />
      </Button>
    </ButtonGroup>
  );
}
