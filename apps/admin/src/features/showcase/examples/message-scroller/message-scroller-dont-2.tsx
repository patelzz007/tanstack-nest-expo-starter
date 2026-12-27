import * as React from "react";

import { GuidelineTranscript } from "@/features/showcase/examples/message-scroller/message-scroller-guideline-sample";

export function MessageScrollerDont2Example(): React.JSX.Element {
  return <GuidelineTranscript opensAt="end" forceFollow />;
}
