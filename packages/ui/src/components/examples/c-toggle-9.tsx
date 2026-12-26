"use client";

import { Toggle } from "@repo/ui/components/toggle";
import { HeartIcon } from "lucide-react";
import { useState } from "react";

export function Pattern(): React.JSX.Element {
  const [pressed, setPressed] = useState(false);

  return (
    <div className="flex items-center justify-center">
      <Toggle aria-label="Toggle favorite" pressed={pressed} onPressedChange={setPressed}>
        {pressed ? <HeartIcon className="fill-current" /> : <HeartIcon />}
      </Toggle>
    </div>
  );
}
