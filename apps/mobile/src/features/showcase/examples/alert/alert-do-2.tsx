import { Alert } from "@repo/ui-native/components/alert";
import CircleCheckIcon from "lucide-react-native/icons/circle-check";
import * as React from "react";

export function AlertDo2Example(): React.JSX.Element {
  return (
    <Alert tone="success" icon={CircleCheckIcon} title="All systems working" message="Everything is set up. You can carry on." />
  );
}
