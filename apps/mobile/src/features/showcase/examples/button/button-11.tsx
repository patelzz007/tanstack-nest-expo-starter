import { IconButton } from "@repo/ui-native/components/icon-button";
import SearchIcon from "lucide-react-native/icons/search";
import * as React from "react";

import { ignorePress } from "../example-support";

export function Button11Example(): React.JSX.Element {
  return <IconButton icon={SearchIcon} label="Search" onPress={ignorePress} />;
}
