import { Button } from "@repo/ui-native/components/button";
import CircleHelpIcon from "lucide-react-native/icons/circle-help";
import * as React from "react";

import { ignorePress } from "../example-support";

export function Button28Example(): React.JSX.Element {
  return <Button label="Help center" variant="link" icon={CircleHelpIcon} onPress={ignorePress} />;
}
