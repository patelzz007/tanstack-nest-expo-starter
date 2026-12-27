import { Alert } from "@repo/ui-native/components/alert";
import CircleXIcon from "lucide-react-native/icons/circle-x";
import * as React from "react";

export function AlertDo1Example(): React.JSX.Element {
  return (
    <Alert
      tone="error"
      icon={CircleXIcon}
      title="Something went wrong"
      message="We could not save your changes. Try again or contact support."
    />
  );
}
