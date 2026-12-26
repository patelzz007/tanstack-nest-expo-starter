import { Button } from "@repo/ui/components/button";
import { ArrowUpRightIcon } from "lucide-react";
import type { ReactElement } from "react";

export function Pattern(): ReactElement {
  return (
    <Button variant="link" className="group/link-button">
      View Documentation
      <ArrowUpRightIcon aria-hidden="true" className="transition-transform group-hover/link-button:rotate-45" />
    </Button>
  );
}
