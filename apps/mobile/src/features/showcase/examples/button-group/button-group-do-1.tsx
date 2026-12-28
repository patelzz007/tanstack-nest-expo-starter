import { Button } from "@repo/ui-native/components/button";
import { ButtonGroup, ButtonGroupSeparator } from "@repo/ui-native/components/button-group";
import { DropdownMenu } from "@repo/ui-native/components/dropdown-menu";
import ChevronDownIcon from "lucide-react-native/icons/chevron-down";
import * as React from "react";

import { ignorePress } from "../example-support";

const OPTIONS = [{ value: "draft", label: "Save as draft" }];

export function ButtonGroupDo1Example(): React.JSX.Element {
  return (
    <ButtonGroup accessibilityLabel="Save" className="self-start">
      <Button label="Save" onPress={ignorePress} />
      <ButtonGroupSeparator tone="primary" />
      <DropdownMenu
        label="More save options"
        variant="primary"
        size="icon"
        icon={ChevronDownIcon}
        items={OPTIONS}
        onSelect={ignorePress}
      />
    </ButtonGroup>
  );
}
