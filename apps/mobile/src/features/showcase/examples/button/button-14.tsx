import { Button } from "@repo/ui-native/components/button";
import CloudDownloadIcon from "lucide-react-native/icons/cloud-download";
import * as React from "react";

import { ignorePress } from "../example-support";

export function Button14Example(): React.JSX.Element {
  return <Button label="Download" icon={CloudDownloadIcon} onPress={ignorePress} />;
}
