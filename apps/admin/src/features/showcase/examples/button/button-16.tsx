import { Button } from "@repo/ui/components/button";
import { GitBranchIcon } from "lucide-react";
import * as React from "react";

export function Button16Example(): React.JSX.Element {
  return (
    <Button variant="secondary">
      <GitBranchIcon aria-hidden="true" />
      Repository
    </Button>
  );
}
