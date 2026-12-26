import { Button } from "@repo/ui/components/button";
import type { JSX } from "react";
import { toast } from "sonner";

export function Pattern(): JSX.Element {
  const showToast = () => {
    toast("Event has been created", {
      description: "Monday, January 3rd at 6:00pm",
    });
  };

  return (
    <div className="flex items-center justify-center">
      <Button onClick={showToast} variant="outline" className="w-fit">
        Show Toast with Description
      </Button>
    </div>
  );
}
