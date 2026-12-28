import { Field } from "@repo/ui-native/components/field";
import { Textarea } from "@repo/ui-native/components/textarea";
import * as React from "react";

export function TextareaDont1Example(): React.JSX.Element {
  const [value, setValue] = React.useState<string>("");
  return (
    <Field label="First name">
      <Textarea value={value} onChange={setValue} />
    </Field>
  );
}
