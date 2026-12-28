import { Button } from "@repo/ui-native/components/button";
import SettingsIcon from "lucide-react-native/icons/settings";
import * as React from "react";

import { ignorePress } from "../example-support";

export function Button20Example(): React.JSX.Element {
  return <Button label="Settings" variant="ghost" icon={SettingsIcon} onPress={ignorePress} />;
}
