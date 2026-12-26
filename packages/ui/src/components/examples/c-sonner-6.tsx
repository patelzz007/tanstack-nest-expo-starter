import { Button } from "@repo/ui/components/button";
import type { JSX } from "react";
import { toast } from "sonner";

export function Pattern(): JSX.Element {
  return (
    <div className="flex items-center justify-center">
      <Button
        onClick={() =>
          toast("Message archived", {
            description: "The conversation has been moved to archive.",
            action: {
              label: "Undo",
              onClick: () => toast.success("Action undone"),
            },
          })
        }
        variant="outline"
        className="w-fit"
      >
        Toast with Action
      </Button>
    </div>
  );
}
