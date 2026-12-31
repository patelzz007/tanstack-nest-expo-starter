// @vitest-environment jsdom
// The small pieces the data table and spreadsheet examples share: the phone card's optional parts, and the readers of
// typed text that refuse what a row cannot hold.
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vite-plus/test";

import { DataTableMobileCard } from "@/features/showcase/examples/data-table/data-table-mobile-card";
import { DOCUMENT_SECTIONS, parsePageCount, withSectionValue } from "@/features/showcase/examples/data-table/data-table-sample";
import { applyBudgetChanges, parsePrice } from "@/features/showcase/examples/spreadsheet/spreadsheet-sample";

afterEach((): void => {
  cleanup();
});

interface Person {
  readonly name: string;
}

describe("the phone card", () => {
  it("draws only a title when there is nothing else", () => {
    render(<DataTableMobileCard<Person> item={{ name: "Ada" }} title="Ada" subtitle="" actions={[]} />);

    expect(screen.getByText("Ada")).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("draws the subtitle, badge, fields and actions it is given", () => {
    render(
      <DataTableMobileCard<Person>
        item={{ name: "Ada" }}
        title="Ada"
        subtitle="Engineer"
        badge={<span>New</span>}
        fields={[{ label: "Team", value: "Core" }]}
        actions={[
          { key: "view", label: "View", description: "Open it", onSelect: (): void => {} },
          { key: "delete", label: "Delete", description: "Remove it", tone: "destructive", onSelect: (): void => {} },
        ]}
      />,
    );

    expect(screen.getByText("Engineer")).toBeTruthy();
    expect(screen.getByText("New")).toBeTruthy();
    expect(screen.getByText("Core")).toBeTruthy();
    expect(screen.getAllByRole("button")).toHaveLength(2);
    fireEvent.click(screen.getByRole("button", { name: "View" }));
  });
});

describe("typed values", () => {
  it("reads a page count or refuses it", () => {
    expect(parsePageCount("12")).toBe(12);
    expect([parsePageCount(" "), parsePageCount("1.5"), parsePageCount("-1")]).toEqual([undefined, undefined, undefined]);
  });

  it("leaves a section as it was when the value does not fit", () => {
    const [section] = DOCUMENT_SECTIONS;
    if (section === undefined) throw new Error("one section");

    expect(withSectionValue(section, "header", "Renamed").header).toBe("Renamed");
    expect(withSectionValue(section, "target", "many")).toBe(section);
  });

  it("reads a price with its sign and commas, or refuses it", () => {
    expect(parsePrice("$1,200")).toBe(1200);
    expect([parsePrice(" "), parsePrice("free"), parsePrice("-1")]).toEqual([undefined, undefined, undefined]);
  });

  it("drops a write a budget line cannot hold", () => {
    const line = { id: "a", item: "Desk", category: "Office", quantity: 1, unitPrice: 2 };
    const write = { rowId: "a", columnId: "quantity", row: line, previousValue: 1, value: "lots" };

    expect(applyBudgetChanges([line], { source: "paste", changes: [write], rejected: [] })).toEqual([line]);
  });
});
