import { Button } from "@repo/ui/components/button";
import { toast } from "@repo/ui/components/toast";
import * as React from "react";

function showToast(): void {
  toast.add({ title: "Invoice sent", description: "To ada@example.com." });
}

export function ToastDo1Example(): React.JSX.Element {
  return (
    <Button variant="outline" onClick={showToast}>
      Send invoice
    </Button>
  );
}
