import { Button } from "@repo/ui-native/components/button";
import { ButtonGroup, ButtonGroupText } from "@repo/ui-native/components/button-group";
import StarIcon from "lucide-react-native/icons/star";
import * as React from "react";

import { ignorePress } from "../example-support";

export function ButtonGroup30Example(): React.JSX.Element {
  return (
    <ButtonGroup accessibilityLabel="Star, 2.4k stars" className="self-start">
      <Button label="Star" icon={StarIcon} onPress={ignorePress} />
      <ButtonGroupText label="2.4k" variant="primary" />
    </ButtonGroup>
  );
}
