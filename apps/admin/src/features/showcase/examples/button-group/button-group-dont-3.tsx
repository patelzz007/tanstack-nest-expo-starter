import { Button } from "@repo/ui/components/button";
import { ButtonGroup } from "@repo/ui/components/button-group";
import * as React from "react";

const VIEWS: readonly string[] = ["Day", "Three days", "Work week", "Week", "Fortnight", "Month", "Quarter", "Year"];

export function ButtonGroupDont3Example(): React.JSX.Element {
  return (
    <div className="w-72 overflow-hidden">
      <ButtonGroup>
        {VIEWS.map((view: string): React.JSX.Element => (
          <Button key={view} variant="outline" className="min-w-0 truncate">
            {view}
          </Button>
        ))}
      </ButtonGroup>
    </div>
  );
}
