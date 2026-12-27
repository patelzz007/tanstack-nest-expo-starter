import { Alert, AlertDescription, AlertTitle } from "@repo/ui/components/alert";
import { Frame, FramePanel } from "@repo/ui/components/frame";
import { InfoIcon } from "lucide-react";
import * as React from "react";

export function Alert12Example(): React.JSX.Element {
  return (
    <div className="mx-auto mb-auto w-full max-w-lg">
      <Frame>
        <FramePanel className="overflow-hidden p-0!">
          <Alert className="border-0 shadow-none">
            <InfoIcon className="text-destructive" />
            <AlertTitle>System Update</AlertTitle>
            <AlertDescription>
              A new system update is available. Please restart your application to apply the changes.
            </AlertDescription>
          </Alert>
        </FramePanel>
      </Frame>
    </div>
  );
}
