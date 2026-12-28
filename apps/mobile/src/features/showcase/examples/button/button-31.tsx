import { Button } from "@repo/ui-native/components/button";
import SendIcon from "lucide-react-native/icons/send";
import * as React from "react";

import { ignorePress } from "../example-support";

export function Button31Example(): React.JSX.Element {
  return <Button label="Send message" size="lg" icon={SendIcon} iconPosition="end" onPress={ignorePress} />;
}
