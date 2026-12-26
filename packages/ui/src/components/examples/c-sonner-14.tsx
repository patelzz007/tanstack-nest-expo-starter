"use client";

import { Button } from "@repo/ui/components/button";
import { Separator } from "@repo/ui/components/separator";
import { XIcon } from "lucide-react";
import type { JSX } from "react";
import { toast } from "sonner";

export function Pattern(): JSX.Element {
  const showToast = () => {
    toast.custom(() => (
      <div className="flex w-[356px] flex-col gap-3 rounded-md border border-transparent bg-invert p-4 text-invert-foreground shadow-lg">
        <div className="flex items-start gap-3">
          <div className="flex size-6 shrink-0 items-center justify-center rounded-full bg-red-500 text-white">
            <XIcon className="size-3.5" />
          </div>
          <div className="flex flex-1 flex-col gap-1">
            <p className="text-sm font-semibold">Build Failed</p>
            <p className="text-sm text-invert-foreground/70">Compilation error in 2 files. Fix errors before deploying.</p>
          </div>
        </div>
        <Separator className="bg-border/10" />
        <div className="space-y-1 font-mono text-xs text-invert-foreground/60">
          <p>src/api/auth.ts:42 — TypeError: undefined is not a function</p>
          <p>src/utils/parse.ts:18 — SyntaxError: Unexpected token</p>
        </div>
        <div className="flex gap-2">
          <Button
            size="xs"
            variant="outline"
            className="flex-1 border-border/10 bg-background/10 text-invert-foreground"
            onClick={() => toast.dismiss()}
          >
            View Logs
          </Button>
          <Button
            size="xs"
            className="flex-1 border-red-800 bg-red-500 text-white hover:border-red-900 hover:bg-red-600"
            onClick={() => toast.dismiss()}
          >
            Retry Build
          </Button>
        </div>
      </div>
    ));
  };

  return (
    <div className="flex items-center justify-center">
      <Button onClick={showToast} variant="outline" className="w-fit">
        Invert Error Toast
      </Button>
    </div>
  );
}
