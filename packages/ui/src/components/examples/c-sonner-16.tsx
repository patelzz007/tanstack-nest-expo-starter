"use client";

import { Button } from "@repo/ui/components/button";
import { AlertTriangleIcon } from "lucide-react";
import type { JSX } from "react";
import { toast } from "sonner";

export function Pattern(): JSX.Element {
  const showToast = () => {
    toast.custom(
      () => (
        <div className="flex w-[356px] items-start gap-3 rounded-md border border-transparent bg-invert p-4 text-invert-foreground shadow-lg">
          <div className="flex size-6 shrink-0 items-center justify-center rounded-full bg-amber-500 text-white">
            <AlertTriangleIcon className="size-3.5" />
          </div>
          <div className="flex flex-1 flex-col gap-1">
            <p className="text-sm font-semibold">Session Expiring</p>
            <p className="text-sm text-invert-foreground/70">Your session will expire in 5 minutes due to inactivity.</p>
            <div className="mt-2">
              <Button
                size="xs"
                className="border-amber-700 bg-amber-500 text-white hover:border-amber-800 hover:bg-amber-600"
                onClick={() => {
                  toast.dismiss();
                  toast.success("Session extended");
                }}
              >
                Extend Session
              </Button>
            </div>
          </div>
        </div>
      ),
      { duration: 10000 },
    );
  };

  return (
    <div className="flex items-center justify-center">
      <Button onClick={showToast} variant="outline" className="w-fit">
        Invert Warning Toast
      </Button>
    </div>
  );
}
