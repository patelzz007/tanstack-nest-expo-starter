import { IconButton } from "@repo/ui-native/components/icon-button";
import BellIcon from "lucide-react-native/icons/bell";
import * as React from "react";

import { ignorePress } from "../example-support";

export function Button25Example(): React.JSX.Element {
  return <IconButton icon={BellIcon} label="Notifications" variant="ghost" size="sm" onPress={ignorePress} />;
}
