import { Field } from "@repo/ui-native/components/field";
import { Input } from "@repo/ui-native/components/input";
import * as React from "react";

export function Input13Example(): React.JSX.Element {
  const [value, setValue] = React.useState<string>("");
  return (
    <Field label="Company name" required>
      <Input value={value} onChange={setValue} />
    </Field>
  );
}
