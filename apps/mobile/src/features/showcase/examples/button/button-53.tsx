import { Button } from "@repo/ui-native/components/button";
import ArrowRightIcon from "lucide-react-native/icons/arrow-right";
import * as React from "react";

import { ignorePress } from "../example-support";

export function Button53Example(): React.JSX.Element {
  return <Button label="Get started" icon={ArrowRightIcon} iconPosition="end" onPress={ignorePress} className="rounded-full" />;
}
