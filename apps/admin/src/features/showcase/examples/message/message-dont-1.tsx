import { Bubble, BubbleContent } from "@repo/ui/components/bubble";
import { Message, MessageContent } from "@repo/ui/components/message";
import * as React from "react";

export function MessageDont1Example(): React.JSX.Element {
  return (
    <div className="flex w-full max-w-sm flex-col gap-3">
      <Message>
        <MessageContent>
          <Bubble variant="muted">
            <BubbleContent>Staging is green.</BubbleContent>
          </Bubble>
        </MessageContent>
      </Message>
      <Message>
        <MessageContent>
          <Bubble variant="muted">
            <BubbleContent>Hold the release until billing lands.</BubbleContent>
          </Bubble>
        </MessageContent>
      </Message>
    </div>
  );
}
