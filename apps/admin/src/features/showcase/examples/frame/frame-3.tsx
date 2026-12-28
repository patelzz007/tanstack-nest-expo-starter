import { Frame, FrameDescription, FrameHeader, FramePanel, FrameTitle } from "@repo/ui/components/frame";
import * as React from "react";

export function Frame3Example(): React.JSX.Element {
  return (
    <Frame className="w-full" stacked>
      <FrameHeader>
        <FrameTitle>Section header</FrameTitle>
        <FrameDescription>Description for the section</FrameDescription>
      </FrameHeader>
      <FramePanel>
        <h2 className="text-sm font-semibold">Stacked panel</h2>
        <p className="text-sm text-muted-foreground">Section description</p>
      </FramePanel>
      <FramePanel>
        <h2 className="text-sm font-semibold">Stacked panel</h2>
        <p className="text-sm text-muted-foreground">Section description</p>
      </FramePanel>
    </Frame>
  );
}
