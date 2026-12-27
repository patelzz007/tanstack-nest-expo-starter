import { Badge } from "@repo/ui-native/components/badge";
import CheckIcon from "lucide-react-native/icons/check";
import * as React from "react";

export function Badge20Example(): React.JSX.Element {
  return <Badge label="Verified" icon={CheckIcon} variant="outline" />;
}
