import { Button } from "@repo/ui/components/button";
import { SearchIcon } from "lucide-react";
import * as React from "react";

export function Button11Example(): React.JSX.Element {
  return (
    <Button size="icon" aria-label="Search">
      <SearchIcon aria-hidden="true" />
    </Button>
  );
}
