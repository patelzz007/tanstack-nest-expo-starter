import { Button } from "@repo/ui/components/button";
import { Trash2Icon } from "lucide-react";
import type { ReactElement } from "react";

export function Pattern(): ReactElement {
  return (
    <Button variant="destructive">
      <Trash2Icon aria-hidden="true" />
      Delete Account
    </Button>
  );
}
