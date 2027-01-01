// @vitest-environment jsdom
import { SupplierQualityRowSchema } from "@repo/contracts/showcase";
import { act, fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import {
  acceptTone,
  CATEGORY_OPTIONS,
  DataTableScenario18Example,
  SUPPLIER_DATASET,
} from "@/features/showcase/examples/data-table/data-table-scenario-18";

import {
  bodyCell,
  kpiLabels,
  kpiTile,
  pageViolations,
  rowIds,
  tableNamed,
  useScenarioHarness,
} from "./data-table-scenario-16-30-harness";
import { lastQuery, renderOver, settle, storedApi, storedRows } from "./data-table-scenario-api";

useScenarioHarness();

/** The 28 suppliers the API stores. */
const SUPPLIERS = storedRows(SUPPLIER_DATASET, SupplierQualityRowSchema);

/** The suppliers, lowest accept rate first, as the board opens. */
const LOWEST_FIRST = SUPPLIERS.toSorted((left, right) => left.acceptRate - right.acceptRate);

/** Picks an option of an open select. */
function pick(name: string | RegExp): void {
  const option = screen.getByRole("option", { name });
  act((): void => {
    fireEvent.pointerDown(option, { pointerType: "mouse" });
    fireEvent.click(option);
  });
}

describe("scenario 18, Supplier Quality Board", () => {
  it("asks the API for the weakest suppliers first, all 28 in one page, and draws each lot on the shared axis, under three key figures", async () => {
    const api = storedApi(SUPPLIER_DATASET);
    await renderOver(api, <DataTableScenario18Example />);
    expect(api.asked.at(0)).toEqual({
      datasetId: SUPPLIER_DATASET,
      query: {
        sorting: [{ field: "acceptRate", direction: "asc", nulls: "last" }],
        filter: null,
        search: "",
        pagination: { kind: "offset", pageIndex: 0, pageSize: 100 },
        grouping: [],
      },
    });
    const table = tableNamed("Supplier quality board");
    expect(rowIds(table)).toEqual(LOWEST_FIRST.map((row) => row.id));
    const [first] = LOWEST_FIRST;
    expect(bodyCell(table, first?.id ?? "", "lotScores").querySelector('[data-slot^="cell-strip"]')).not.toBeNull();
    expect(bodyCell(table, first?.id ?? "", "supplier").getAttribute("data-pinned")).toBe("start");
    expect(kpiLabels("Supplier quality key figures")).toEqual(["spend", "lots", "acceptRate"]);
    expect(kpiTile("spend").textContent).toMatch(/RM/u);
    expect(await pageViolations()).toEqual([]);
  });

  it("asks for the highest spend first when its header is pressed", async () => {
    const api = storedApi(SUPPLIER_DATASET);
    await renderOver(api, <DataTableScenario18Example />);
    const table = tableNamed("Supplier quality board");
    fireEvent.click(within(table).getByRole("button", { name: /^Spend, Sort/u }));
    await settle((): void => {
      expect(lastQuery(api.asked)?.sorting).toEqual([{ field: "spend", direction: "desc", nulls: "last" }]);
      expect(rowIds(table)).toEqual(SUPPLIERS.toSorted((left, right) => right.spend - left.spend).map((row) => row.id));
    });
  });

  it("asks for one category with the filter, and shows every supplier again with All", async () => {
    const api = storedApi(SUPPLIER_DATASET);
    await renderOver(api, <DataTableScenario18Example />);
    const table = tableNamed("Supplier quality board");
    const [category] = CATEGORY_OPTIONS;
    act(() => fireEvent.click(screen.getByRole("combobox", { name: /Category/u })));
    await settle((): void => {
      expect(screen.getByRole("option", { name: new RegExp(`^${category?.label ?? ""} \\(`, "u") })).toBeDefined();
    });
    pick(new RegExp(`^${category?.label ?? ""} \\(`, "u"));
    await settle((): void => {
      expect(JSON.stringify(lastQuery(api.asked)?.filter)).toContain(`"${category?.value ?? ""}"`);
      expect(rowIds(table)).toEqual(LOWEST_FIRST.filter((row) => row.category === category?.value).map((row) => row.id));
    });
    act(() => fireEvent.click(screen.getByRole("combobox", { name: /Category/u })));
    await settle((): void => {
      expect(screen.getByRole("option", { name: /^All \(/u })).toBeDefined();
    });
    pick(/^All \(/u);
    await settle((): void => {
      expect(rowIds(table)).toEqual(LOWEST_FIRST.map((row) => row.id));
    });
  });

  it("writes the API's count of each category's suppliers beside its choice, and every supplier beside All", async () => {
    const api = storedApi(SUPPLIER_DATASET);
    await renderOver(api, <DataTableScenario18Example />);
    act(() => fireEvent.click(screen.getByRole("combobox", { name: /Category/u })));
    const counted = CATEGORY_OPTIONS.map(
      (option) => `${option.label} (${String(SUPPLIERS.filter((row) => row.category === option.value).length)})`,
    );
    await settle((): void => {
      expect(api.facets.at(0)?.request.fields).toEqual(["category"]);
      expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual([
        `All (${String(SUPPLIERS.length)})`,
        ...counted,
      ]);
    });
  });

  it("widens a column from its resize handle", async () => {
    await renderOver(storedApi(SUPPLIER_DATASET), <DataTableScenario18Example />);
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
