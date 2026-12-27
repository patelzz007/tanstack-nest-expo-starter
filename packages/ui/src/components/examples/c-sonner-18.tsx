import { Button } from "@repo/ui/components/button";
import type { JSX } from "react";
import { toast } from "sonner";

export function Pattern(): JSX.Element {
  return (
    <div className="flex items-center justify-center">
      <Button
        onClick={() =>
          toast("File uploaded successfully", {
            description: "report-2025.pdf has been saved to your documents.",
            closeButton: true,
            classNames: {
              closeButton: "left-auto! -right-4! -top-1!",
            },
          })
        }
        variant="outline"
        className="w-fit"
      >
        Toast with Close Button
      </Button>
    </div>
  );
}
