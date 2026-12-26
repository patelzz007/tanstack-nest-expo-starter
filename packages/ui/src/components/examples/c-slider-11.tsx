"use client";

import { Label } from "@repo/ui/components/label";
import { Slider } from "@repo/ui/components/slider";
import { useState, type JSX } from "react";

export function Pattern(): JSX.Element {
  const [value, setValue] = useState(50);
  const min = 0;
  const max = 100;
  const percentage = ((value - min) / (max - min)) * 100;

  return (
    <div className="mx-auto grid w-full max-w-sm gap-4">
      <Label className="text-sm font-medium">Volume</Label>
      <div className="relative pt-7">
        <div
          className="absolute top-0 rounded bg-foreground px-2 py-0.5 text-xs font-semibold text-background tabular-nums"
          style={{
            left: `${percentage}%`,
            transform: "translateX(-50%)",
          }}
        >
          {value}%
          <div className="absolute -bottom-1 left-1/2 size-2 -translate-x-1/2 rotate-45 bg-foreground" />
        </div>
        <Slider
          value={[value]}
          onValueChange={(val) => {
            for (const next of [val].flat()) setValue(next);
          }}
          min={min}
          max={max}
          step={1}
        />
      </div>
    </div>
  );
}
