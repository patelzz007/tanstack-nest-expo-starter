import { Field } from "@repo/ui-native/components/field";
import { Input } from "@repo/ui-native/components/input";
import * as React from "react";

export function Input7Example(): React.JSX.Element {
  const [value, setValue] = React.useState<string>("");
  return (
    <Field label="Password">
      <Input value={value} onChange={setValue} secureTextEntry textContentType="password" autoComplete="password" />
    </Field>
  );
}
