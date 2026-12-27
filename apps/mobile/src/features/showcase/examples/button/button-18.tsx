import { Button } from "@repo/ui-native/components/button";
import PlusIcon from "lucide-react-native/icons/plus";
import * as React from "react";

import { ignorePress } from "../example-support";

export function Button18Example(): React.JSX.Element {
  return <Button label="Add item" variant="outline" icon={PlusIcon} onPress={ignorePress} />;
}
