import { Button } from "@repo/ui/components/button";
import { toast } from "@repo/ui/components/toast";
import * as React from "react";

function showToast(): void {
  const id = toast.add({
    title: "Message archived",
    actionProps: {
      children: "Undo",
      onClick: (): void => {
        toast.close(id);
      },
    },
  });
}

export function ToastDo2Example(): React.JSX.Element {
  return (
    <Button variant="outline" onClick={showToast}>
      Archive message
    </Button>
  );
}
