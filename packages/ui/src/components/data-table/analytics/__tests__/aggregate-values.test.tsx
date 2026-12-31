import { DEFAULT_AGGREGATION_LABELS } from "@repo/ui/components/data-table";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import { AggregateValues } from "../aggregate-values";

describe("AggregateValues", () => {
  it("reads an aggregate missing from the entries, as a server response may leave one out, as no value", () => {
    render(
      <AggregateValues
        measure={{
          columnId: "amount",
          label: "Amount",
          source: { kind: "decimal" },
          weightColumnId: null,
          aggregations: [{ request: { aggregator: "sum" }, label: "Sum" }],
          format: undefined,
        }}
        entries={[]}
        labels={DEFAULT_AGGREGATION_LABELS}
        locale="en-MY"
      />,
    );
    const value = document.querySelector("[data-aggregator=sum]");
    expect(value).toHaveAttribute("data-kind", "empty");
    expect(value).toHaveTextContent("Sum of Amount: —No value");
    expect(screen.getByText("—")).toHaveAttribute("aria-hidden", "true");
  });
});
