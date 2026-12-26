import { Field } from "@repo/ui/components/field";
import { Input } from "@repo/ui/components/input";

export function Pattern(): React.JSX.Element {
  return (
    <Field className="max-w-xs">
      <Input id="basic-input" type="text" placeholder="Basic Input" />
    </Field>
  );
}
