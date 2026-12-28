import { DateSelector, type DateSelectorValue } from "@repo/ui/components/date-selector";
import * as React from "react";

export function DateSelectorDont2Example(): React.JSX.Element {
  const [value, setValue] = React.useState<DateSelectorValue | undefined>();
  return <DateSelector value={value} onChange={setValue} label="Birthday" />;
}
