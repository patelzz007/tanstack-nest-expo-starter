import { Button } from "@repo/ui/components/button";
import { ExternalLinkIcon } from "lucide-react";
import * as React from "react";

export function Button17Example(): React.JSX.Element {
  return (
    <Button variant="secondary">
      Open Project
      <ExternalLinkIcon aria-hidden="true" />
    </Button>
  );
}
