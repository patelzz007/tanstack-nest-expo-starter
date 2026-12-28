import * as React from "react";

import { GuidelineTranscript } from "@/features/showcase/examples/message-scroller/message-scroller-guideline-sample";

export function MessageScrollerDo2Example(): React.JSX.Element {
  return <GuidelineTranscript opensAt="end" forceFollow={false} />;
}
