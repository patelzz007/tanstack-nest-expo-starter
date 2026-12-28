import { Button } from "@repo/ui/components/button";
import { toast } from "@repo/ui/components/toast";
import * as React from "react";

function showToast(): void {
  const id = toast.add({
    title: "Project deleted",
    actionProps: {
      children: "Undo",
      onClick: (): void => {
        toast.close(id);
      },
    },
  });
}

export function ToastDont2Example(): React.JSX.Element {
  return (
    <Button variant="outline" onClick={showToast}>
      Delete project
    </Button>
  );
}
