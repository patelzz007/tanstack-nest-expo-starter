import { Button } from "@repo/ui-native/components/button";
import SlidersHorizontalIcon from "lucide-react-native/icons/sliders-horizontal";
import * as React from "react";

import { ignorePress } from "../example-support";

export function Button19Example(): React.JSX.Element {
  return <Button label="Options" variant="outline" icon={SlidersHorizontalIcon} iconPosition="end" onPress={ignorePress} />;
}
