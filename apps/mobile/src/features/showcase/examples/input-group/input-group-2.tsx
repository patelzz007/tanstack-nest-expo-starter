import { Field } from "@repo/ui-native/components/field";
import { InputGroup } from "@repo/ui-native/components/input-group";
import SearchIcon from "lucide-react-native/icons/search";
import * as React from "react";

import { ignorePress } from "../example-support";

export function InputGroup2Example(): React.JSX.Element {
  return (
    <Field label="Search" disabled>
      <InputGroup value="" onChange={ignorePress} leadingIcon={SearchIcon} placeholder="Search…" />
    </Field>
  );
}
