import { Button } from "@repo/ui-native/components/button";
import * as React from "react";

import { ignorePress } from "../example-support";

export function Button6Example(): React.JSX.Element {
  return <Button label="Link" variant="link" onPress={ignorePress} />;
}
