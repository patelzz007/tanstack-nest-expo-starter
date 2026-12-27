import * as React from "react";

import { GuidelineStepper } from "@/features/showcase/examples/stepper/stepper-guideline-sample";

const STEPS: readonly string[] = ["Details", "Payment", "Confirm"];

export function StepperDo2Example(): React.JSX.Element {
  return <GuidelineStepper titles={STEPS} initialStep={3} showTitles marksDone />;
}
