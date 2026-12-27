import { Button } from "@repo/ui/components/button";
import { Trash2Icon } from "lucide-react";
import * as React from "react";

export function ButtonDo3Example(): React.JSX.Element {
  return (
    <Button variant="destructive">
      <Trash2Icon aria-hidden="true" />
      Delete project
    </Button>
  );
}
