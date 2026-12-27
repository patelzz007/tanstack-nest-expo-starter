"use client";

import { Label } from "@repo/ui/components/label";
import { Slider } from "@repo/ui/components/slider";
import { useState, type JSX } from "react";

export function Pattern(): JSX.Element {
  const [value, setValue] = useState<readonly number[]>([0.3, 0.7]);

  return (
    <div className="mx-auto grid w-full max-w-sm gap-4">
      <div className="flex items-center justify-between gap-2">
        <Label htmlFor="slider-controlled" className="text-sm font-medium">
          Controlled Range
        </Label>
        <span className="text-xs font-semibold text-secondary-foreground">
          {value.map((bound) => bound.toFixed(1)).join(" – ")}
        </span>
      </div>
      <Slider id="slider-controlled" value={value} onValueChange={(val) => setValue([val].flat())} min={0} max={1} step={0.1} />
    </div>
  );
}
