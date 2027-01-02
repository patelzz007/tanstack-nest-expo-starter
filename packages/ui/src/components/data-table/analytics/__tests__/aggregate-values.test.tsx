import { ColumnFormatSchema, GridDecimal } from "@repo/ui-kit-logic";
import { DEFAULT_AGGREGATION_LABELS } from "@repo/ui/components/data-table";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import { AggregateValues, AggregateValueText } from "../aggregate-values";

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

  it("labels each of several aggregates, reads a number as it is shown, and gives an error its reason as the title", () => {
    render(
      <AggregateValues
        measure={{
          columnId: "amount",
          label: "Amount",
          source: { kind: "decimal" },
          weightColumnId: null,
          aggregations: [
            { request: { aggregator: "count" }, label: "Count" },
            { request: { aggregator: "median" }, label: "Median" },
          ],
          format: undefined,
        }}
        entries={[
          { measure: "amount", aggregator: "count", value: { kind: "count", value: 3 } },
          {
            measure: "amount",
            aggregator: "median",
            value: { kind: "error", code: "aggregator-failed", message: "The median failed" },
          },
        ]}
        labels={DEFAULT_AGGREGATION_LABELS}
        locale="en-MY"
      />,
    );
    const count = document.querySelector("[data-aggregator=count]");
    expect(count).toHaveAttribute("data-kind", "formatted");
    expect(count).not.toHaveAttribute("title");
    expect(screen.getByText("Count")).toBeInTheDocument();
    expect(screen.getByText("3")).not.toHaveAttribute("aria-hidden");
    const median = document.querySelector("[data-aggregator=median]");
    expect(median).toHaveAttribute("data-kind", "error");
    expect(median).toHaveAttribute("title", "The median failed");
    expect(screen.getByText("Median")).toBeInTheDocument();
  });

  it("gives a negative its format's tone, mutes a zero base, and names a value its format cannot write", () => {
    const { unmount } = render(
      <AggregateValues
        measure={{
          columnId: "amount",
          label: "Amount",
          source: { kind: "decimal" },
          weightColumnId: null,
          aggregations: [
            { request: { aggregator: "sum" }, label: "Sum" },
            { request: { aggregator: "min" }, label: "Smallest" },
          ],
          format: ColumnFormatSchema.parse({ type: "number", negative: "tone" }),
        }}
        entries={[
          { measure: "amount", aggregator: "sum", value: { kind: "decimal", value: GridDecimal.fromBigInt(-5n) } },
          { measure: "amount", aggregator: "min", value: { kind: "division-by-zero" } },
        ]}
        labels={DEFAULT_AGGREGATION_LABELS}
        locale="en-MY"
      />,
    );
    expect(document.querySelector("[data-aggregator=sum]")).toHaveClass("text-destructive-foreground");
    expect(document.querySelector("[data-aggregator=min]")).toHaveAttribute("data-kind", "division-by-zero");
    expect(screen.getByText(DEFAULT_AGGREGATION_LABELS.divisionByZeroName)).toHaveClass("sr-only");
    unmount();
    render(
      <AggregateValues
        measure={{
          columnId: "amount",
          label: "Amount",
          source: { kind: "decimal" },
          weightColumnId: null,
          aggregations: [{ request: { aggregator: "sum" }, label: "Sum" }],
          format: ColumnFormatSchema.parse({ type: "currency", currency: "ZZZ" }),
        }}
        entries={[{ measure: "amount", aggregator: "sum", value: { kind: "decimal", value: GridDecimal.fromBigInt(5n) } }]}
        labels={DEFAULT_AGGREGATION_LABELS}
        locale="en-MY"
      />,
    );
    expect(document.querySelector("[data-aggregator=sum]")).toHaveAttribute("data-kind", "invalid");
  });
});

describe("AggregateValueText", () => {
  it("writes a number as it is read, and gives an error its reason as the title and its words to a screen reader", () => {
    const { unmount } = render(
      <AggregateValueText
        value={{ kind: "count", value: 3 }}
        aggregator="count"
        format={undefined}
        labels={DEFAULT_AGGREGATION_LABELS}
        locale="en-MY"
      />,
    );
    expect(screen.getByText("3")).not.toHaveAttribute("aria-hidden");
    expect(document.querySelector("[data-aggregator=count]")).not.toHaveAttribute("title");
    unmount();
    render(
      <AggregateValueText
        value={{ kind: "error", code: "aggregator-failed", message: "The median failed" }}
        aggregator="median"
        format={undefined}
        labels={DEFAULT_AGGREGATION_LABELS}
        locale="en-MY"
      />,
    );
    expect(document.querySelector("[data-aggregator=median]")).toHaveAttribute("title", "The median failed");
    expect(screen.getByText(`${DEFAULT_AGGREGATION_LABELS.error}: The median failed`)).toHaveClass("sr-only");
  });
});
