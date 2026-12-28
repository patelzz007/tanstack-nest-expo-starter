import { Field } from "@repo/ui-native/components/field";
import { Textarea } from "@repo/ui-native/components/textarea";
import * as React from "react";

export function Label3Example(): React.JSX.Element {
  const [value, setValue] = React.useState<string>("");
  return (
    <Field label="Message">
      <Textarea value={value} onChange={setValue} />
    </Field>
  );
}
