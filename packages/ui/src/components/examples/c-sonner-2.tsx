import { Button } from "@repo/ui/components/button";
import type { JSX } from "react";
import { toast } from "sonner";

function showToast(): void {
  toast("Event has been created", {
    description: "Monday, January 3rd at 6:00pm",
  });
}

export function Pattern(): JSX.Element {
  return (
    <div className="flex items-center justify-center">
      <Button onClick={showToast} variant="outline" className="w-fit">
        Show Toast with Description
      </Button>
    </div>
  );
}
