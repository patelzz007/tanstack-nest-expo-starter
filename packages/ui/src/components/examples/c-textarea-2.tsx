import { Textarea } from "@repo/ui/components/textarea";
import type { JSX } from "react";

export function Pattern(): JSX.Element {
  return (
    <div className="mx-auto w-full max-w-xs">
      <Textarea placeholder="Type your message here…" aria-invalid="true" className="w-full" />
    </div>
  );
}
