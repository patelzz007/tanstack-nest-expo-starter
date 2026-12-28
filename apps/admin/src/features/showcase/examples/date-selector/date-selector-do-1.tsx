import { DateSelector, type DateSelectorValue } from "@repo/ui/components/date-selector";
import * as React from "react";

export function DateSelectorDo1Example(): React.JSX.Element {
  const [value, setValue] = React.useState<DateSelectorValue | undefined>();
  return (
    <DateSelector
      value={value}
      onChange={setValue}
      label="Invoice period"
      periodTypes={["month", "quarter", "year"]}
      defaultPeriodType="month"
    />
  );
}
