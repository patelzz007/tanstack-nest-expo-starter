import { Button } from "@repo/ui-native/components/button";
import Trash2Icon from "lucide-react-native/icons/trash-2";
import * as React from "react";

import { ignorePress } from "../example-support";

export function ButtonDo3Example(): React.JSX.Element {
  return <Button label="Delete account" variant="destructive" icon={Trash2Icon} onPress={ignorePress} />;
}
