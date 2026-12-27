import { Input } from "@repo/ui/components/input";
import { Label } from "@repo/ui/components/label";
import { Slider } from "@repo/ui/components/slider";
import { useState, type JSX } from "react";

export function Pattern(): JSX.Element {
  const [value, setValue] = useState(50);

  return (
    <div className="mx-auto grid w-full max-w-sm gap-4">
      <div className="flex items-center justify-between">
        <Label htmlFor="slider-input" className="text-sm font-medium">
          Opacity
        </Label>
        <div className="flex items-center gap-1.5">
          <Input
            id="slider-input"
            type="number"
            value={value}
            onChange={(e) => {
              const v = Number(e.target.value);
              if (v >= 0 && v <= 100) setValue(v);
            }}
            min={0}
            max={100}
            className="h-8 w-16 text-center text-sm tabular-nums"
          />
          <span className="text-xs text-muted-foreground">%</span>
        </div>
      </div>
      <Slider
        value={[value]}
        onValueChange={(val) => {
          for (const next of [val].flat()) setValue(next);
        }}
        max={100}
        step={1}
      />
    </div>
  );
}
