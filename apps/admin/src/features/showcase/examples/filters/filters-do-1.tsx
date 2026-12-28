import { Filters } from "@repo/ui/components/filters/filters";
import { createFilterQuery } from "@repo/ui/components/filters/filters-query";
import type { FilterField, FilterQuery } from "@repo/ui/components/filters/filters-types";
import * as React from "react";

const FIELDS: readonly FilterField[] = [
  {
    id: "status",
    label: "Status",
    type: "select",
    options: [
      { value: "open", label: "Open" },
      { value: "paid", label: "Paid" },
      { value: "overdue", label: "Overdue" },
    ],
  },
  { id: "customer", label: "Customer", type: "text" },
];

export function FiltersDo1Example(): React.JSX.Element {
  const [query, setQuery] = React.useState<FilterQuery>(() => createFilterQuery([]));
  return <Filters fields={FIELDS} query={query} onQueryChange={setQuery} />;
}
