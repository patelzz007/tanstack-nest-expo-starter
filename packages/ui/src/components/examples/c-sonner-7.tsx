"use client";

import { Button } from "@repo/ui/components/button";
import type { JSX } from "react";
import { toast } from "sonner";

function handleDeploy(): void {
  toast.promise(new Promise<{ name: string }>((resolve) => setTimeout(() => resolve({ name: "production" }), 2000)), {
    loading: "Deploying to production...",
    success: (data) => `Deployed to ${data.name} successfully`,
    error: "Deployment failed. Please try again.",
  });
}

export function Pattern(): JSX.Element {
  return (
    <div className="flex items-center justify-center">
      <Button onClick={handleDeploy} variant="outline" className="w-fit">
        Deploy
      </Button>
    </div>
  );
}
