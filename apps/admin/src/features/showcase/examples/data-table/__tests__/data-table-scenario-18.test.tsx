// @vitest-environment jsdom
import { act, fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import {
  acceptTone,
  categoryOptions,
  DataTableScenario18Example,
  SUPPLIER_ROWS,
} from "@/features/showcase/examples/data-table/data-table-scenario-18";

import {
  bodyCell,
  kpiLabels,
  kpiTile,
  pageViolations,
  renderScenario,
  rowIds,
  tableNamed,
  useScenarioHarness,
} from "./data-table-scenario-16-30-harness";

useScenarioHarness();

/** The suppliers, lowest accept rate first, as the board opens. */
const LOWEST_FIRST = SUPPLIER_ROWS.toSorted((left, right) => left.acceptRate - right.acceptRate);

/** Picks an option of an open select. */
function pick(name: string | RegExp): void {
  const option = screen.getByRole("option", { name });
  act((): void => {
    fireEvent.pointerDown(option, { pointerType: "mouse" });
    fireEvent.click(option);
  });
}

describe("scenario 18, Supplier Quality Board", () => {
  it("lists the 28 seeded suppliers, weakest first, each lot on the shared axis, under three key figures", async () => {
    renderScenario(<DataTableScenario18Example />);
    const table = tableNamed("Supplier quality board");
    expect(rowIds(table)).toEqual(LOWEST_FIRST.map((row) => row.id));
    const [first] = LOWEST_FIRST;
    const lots = bodyCell(table, first?.id ?? "", "lotScores");
    expect(lots.querySelector('[data-slot^="cell-strip"]')).not.toBeNull();
    expect(bodyCell(table, first?.id ?? "", "supplier").getAttribute("data-pinned")).toBe("start");
    expect(kpiLabels("Supplier quality key figures")).toEqual(["spend", "lots", "acceptRate"]);
    expect(kpiTile("spend").textContent).toMatch(/RM/u);
    expect(await pageViolations()).toEqual([]);
  });

  it("sorts by spend, highest first, when its header is pressed", () => {
    renderScenario(<DataTableScenario18Example />);
    const table = tableNamed("Supplier quality board");
    fireEvent.click(within(table).getByRole("button", { name: /^Spend, Sort/u }));
    expect(rowIds(table)).toEqual(SUPPLIER_ROWS.toSorted((left, right) => right.spend - left.spend).map((row) => row.id));
  });

  it("narrows to one category with the filter, and back to every supplier", () => {
    renderScenario(<DataTableScenario18Example />);
    const table = tableNamed("Supplier quality board");
    const [category] = categoryOptions(SUPPLIER_ROWS);
    act(() => fireEvent.click(screen.getByRole("combobox", { name: /Category/u })));
    pick(new RegExp(`^${category?.label ?? ""} \\(`, "u"));
    expect(rowIds(table)).toEqual(LOWEST_FIRST.filter((row) => row.category === category?.value).map((row) => row.id));
    act(() => fireEvent.click(screen.getByRole("combobox", { name: /Category/u })));
    pick(/^All \(/u);
    expect(rowIds(table)).toHaveLength(SUPPLIER_ROWS.length);
  });

  it("counts each category's suppliers beside its choice, and every supplier beside All", () => {
    renderScenario(<DataTableScenario18Example />);
    act(() => fireEvent.click(screen.getByRole("combobox", { name: /Category/u })));
    const counted = categoryOptions(SUPPLIER_ROWS).map(
      (option) => `${option.label} (${String(SUPPLIER_ROWS.filter((row) => row.category === option.value).length)})`,
    );
    expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual([
      `All (${String(SUPPLIER_ROWS.length)})`,
      ...counted,
    ]);
  });

  it("widens a column from its resize handle", () => {
    renderScenario(<DataTableScenario18Example />);
    const handle = screen.getByRole("separator", { name: "Resize Supplier" });
    const before = Number(handle.getAttribute("aria-valuenow"));
    fireEvent.keyDown(handle, { key: "ArrowRight" });
    expect(Number(handle.getAttribute("aria-valuenow"))).toBeGreaterThan(before);
  });

  it("tones an accept rate against the 90 % target", () => {
    expect(acceptTone(95)).toBe("success");
    expect(acceptTone(80)).toBe("warning");
    expect(acceptTone(60)).toBe("danger");
  });
});
