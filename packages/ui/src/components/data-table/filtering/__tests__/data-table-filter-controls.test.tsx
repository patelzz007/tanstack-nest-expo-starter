// The column filters' controls on their own, moved from the old DataTable's toolbar: the one-choice select (its "All"
// clears, an option sets, icons line up), the many-choice list (names up to two, counts beyond, toggles, searches,
// clears) and the calendar of days (open ends, its month, unpicking and clearing).
import type { GridFilterOption } from "@repo/ui/internal/data-grid/features/filtering/filtering";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { accessibilityViolations } from "../../../../../test/axe";
import { DataTableDateRangePicker, formatGridDayRange } from "../data-table-date-range-picker";
import {
  DataTableMultiSelectFilter,
  searchGridFilterOptions,
  toggleGridFilterChoice,
  type DataTableMultiSelectFilterLabels,
} from "../data-table-multi-select-filter";
import { DataTableSelectFilter, SELECT_FILTER_ALL_VALUE } from "../data-table-select-filter";

const OPTIONS: readonly GridFilterOption[] = [
  { value: "open", label: "Open", icon: <span data-testid="open-icon">o</span> },
  { value: "closed", label: "Closed" },
  { value: "draft", label: "Draft" },
];

const MULTI_LABELS: DataTableMultiSelectFilterLabels = {
  selected: (count: number): string => `${String(count)} picked`,
  noOptions: "Nothing matches",
  clear: "Clear the Status filter",
};

afterEach((): void => {
  cleanup();
});

/** Opens the popup its trigger names. */
function open(name: RegExp): void {
  act((): void => {
    fireEvent.click(screen.getByRole("button", { name }));
  });
}

/** Chooses an option of an open select, as a pointer does. */
function pick(option: HTMLElement): void {
  act((): void => {
    fireEvent.pointerDown(option, { pointerType: "mouse" });
    fireEvent.click(option);
  });
}

describe("DataTableSelectFilter", () => {
  it("puts a filter glyph on All when an option has an icon, and All clears the filter", (): void => {
    const onChange = vi.fn<(columnId: string, value: string | null) => void>();
    render(
      <DataTableSelectFilter
        columnId="status"
        label="Status"
        options={OPTIONS}
        value="open"
        allLabel="All"
        onChange={onChange}
      />,
    );
    act((): void => {
      fireEvent.click(screen.getByRole("combobox"));
    });

    expect(document.querySelectorAll('[data-slot="filter-option-icon"]').length).toBe(2);
    pick(screen.getByRole("option", { name: "All" }));
    expect(onChange).toHaveBeenLastCalledWith("status", null);
    // The DataTable owns the one live region; the filter adds none.
    expect(document.querySelector("[aria-live]")).toBeNull();
  });

  it("sets the chosen option, and shows bare labels when no option has an icon", (): void => {
    const onChange = vi.fn<(columnId: string, value: string | null) => void>();
    const bare = OPTIONS.map((option: GridFilterOption): GridFilterOption => ({ value: option.value, label: option.label }));
    render(
      <DataTableSelectFilter columnId="status" label="Status" options={bare} value={null} allLabel="All" onChange={onChange} />,
    );
    act((): void => {
      fireEvent.click(screen.getByRole("combobox"));
    });

    expect(document.querySelector('[data-slot="filter-option-icon"]')).toBeNull();
    pick(screen.getByRole("option", { name: "Closed" }));
    expect(onChange).toHaveBeenLastCalledWith("status", "closed");
  });

  it("is named by its label and its choice, and passes axe", async (): Promise<void> => {
    const { container } = render(
      <DataTableSelectFilter columnId="status" label="Status" options={OPTIONS} value={null} allLabel="All" onChange={vi.fn()} />,
    );

    expect(screen.getByRole("combobox").textContent).toContain("Status:");
    expect(SELECT_FILTER_ALL_VALUE).toBe("__all__");
    expect(await accessibilityViolations(container)).toEqual([]);
  });
});

describe("DataTableMultiSelectFilter", () => {
  it("names a counted option by its words and its count, in the label pack's wording (WCAG 2.5.3)", (): void => {
    const counts: ReadonlyMap<string, number> = new Map([
      ["open", 3],
      ["closed", 1],
    ]);
    const { unmount } = render(
      <DataTableMultiSelectFilter
        columnId="status"
        label="Status"
        options={OPTIONS}
        value={[]}
        counts={counts}
        labels={MULTI_LABELS}
        onChange={vi.fn()}
      />,
    );
    open(/Status/u);

    const counted = screen.getByRole("button", { name: "Open (3)", pressed: false });
    // The count is a word of its own in what shows, so the name holds the visible words in order.
    expect(counted.textContent).toBe("oOpen 3");
    expect(screen.getByRole("button", { name: "Draft", pressed: false })).toBeTruthy();
    unmount();

    render(
      <DataTableMultiSelectFilter
        columnId="status"
        label="Status"
        options={OPTIONS}
        value={[]}
        counts={counts}
        labels={{ ...MULTI_LABELS, optionCount: (label: string, count: number): string => `${label}, ${String(count)} rows` }}
        onChange={vi.fn()}
      />,
    );
    open(/Status/u);
    expect(screen.getByRole("button", { name: "Closed, 1 rows" })).toBeTruthy();
  });

  it("counts more than two choices on its trigger, and clears them", (): void => {
    const onChange = vi.fn<(columnId: string, value: readonly string[]) => void>();
    render(
      <DataTableMultiSelectFilter
        columnId="status"
        label="Status"
        options={OPTIONS}
        value={["open", "closed", "draft"]}
        labels={MULTI_LABELS}
        onChange={onChange}
      />,
    );

    expect(screen.getByRole("button", { name: /Status/u }).textContent).toContain("3 picked");
    open(/Status/u);
    act((): void => {
      fireEvent.click(screen.getByRole("button", { name: "Clear the Status filter" }));
    });
    expect(onChange).toHaveBeenLastCalledWith("status", []);
  });

  it("names up to two choices, shows icons, toggles an option and says when the search matches nothing", (): void => {
    const onChange = vi.fn<(columnId: string, value: readonly string[]) => void>();
    render(
      <DataTableMultiSelectFilter
        columnId="status"
        label="Status"
        options={OPTIONS}
        value={["open"]}
        labels={MULTI_LABELS}
        onChange={onChange}
      />,
    );

    expect(screen.getByRole("button", { name: /Status/u }).textContent).toContain("Open");
    open(/Status/u);
    expect(screen.getByTestId("open-icon")).toBeTruthy();
    act((): void => {
      fireEvent.click(screen.getByRole("button", { name: /Closed/u, pressed: false }));
    });
    expect(onChange).toHaveBeenLastCalledWith("status", ["open", "closed"]);
    act((): void => {
      fireEvent.click(screen.getByRole("button", { name: /Open/u, pressed: true }));
    });
    expect(onChange).toHaveBeenLastCalledWith("status", []);
    act((): void => {
      fireEvent.change(screen.getByRole("textbox", { name: "Status" }), { target: { value: "zzz" } });
    });
    expect(screen.getByText("Nothing matches")).toBeTruthy();
  });

  it("shows no clear button and no choice with nothing chosen, and passes axe open", async (): Promise<void> => {
    render(
      <DataTableMultiSelectFilter
        columnId="status"
        label="Status"
        options={OPTIONS}
        value={[]}
        labels={MULTI_LABELS}
        onChange={vi.fn()}
      />,
    );
    open(/Status/u);

    expect(screen.queryByRole("button", { name: "Clear the Status filter" })).toBeNull();
    expect(await accessibilityViolations(document.body)).toEqual([]);
  });

  it("searches labels ignoring case, and toggles a choice in and out", (): void => {
    expect(searchGridFilterOptions(OPTIONS, "")).toEqual(OPTIONS);
    expect(searchGridFilterOptions(OPTIONS, "dRa").map((option: GridFilterOption): string => option.value)).toEqual(["draft"]);
    expect(toggleGridFilterChoice(["open"], "draft")).toEqual(["open", "draft"]);
    expect(toggleGridFilterChoice(["open", "draft"], "open")).toEqual(["draft"]);
  });
});

describe("DataTableDateRangePicker", () => {
  it("opens an empty calendar for a range open at both ends", (): void => {
    render(
      <DataTableDateRangePicker label="Ship date" value={{ from: null, to: null }} clearLabel="Clear dates" onChange={vi.fn()} />,
    );
    open(/Ship date/u);

    expect(document.querySelector("[data-selected=true]")).toBeNull();
  });

  it("opens a range open at its start on its end's month", (): void => {
    render(
      <DataTableDateRangePicker
        label="Ship date"
        value={{ from: null, to: "2026-11-10" }}
        clearLabel="Clear dates"
        onChange={vi.fn()}
      />,
    );
    open(/Ship date/u);

    expect(document.querySelector('button[data-day="2026-11-10"]')).not.toBeNull();
  });

  it("picks days, unpicks the one picked day, and clears the range", (): void => {
    const onChange = vi.fn();
    render(
      <DataTableDateRangePicker
        label="Ship date"
        value={{ from: "2026-11-10", to: "2026-11-10" }}
        clearLabel="Clear dates"
        onChange={onChange}
      />,
    );
    open(/Ship date/u);
    const picked = document.querySelector<HTMLButtonElement>('button[data-day="2026-11-10"]');
    const other = document.querySelector<HTMLButtonElement>('button[data-day="2026-11-12"]');
    if (picked === null || other === null) throw new Error("no day buttons");

    act((): void => {
      fireEvent.click(other);
    });
    expect(onChange).toHaveBeenLastCalledWith({ from: "2026-11-10", to: "2026-11-12" });
    act((): void => {
      fireEvent.click(picked);
    });
    expect(onChange).toHaveBeenLastCalledWith(null);
    onChange.mockClear();
    act((): void => {
      fireEvent.click(screen.getByRole("button", { name: "Clear dates" }));
    });
    expect(onChange).toHaveBeenCalledWith(null);
  });

  it("opens on today without a range, and shows no clear button", async (): Promise<void> => {
    render(<DataTableDateRangePicker label="Ship date" value={null} clearLabel="Clear dates" onChange={vi.fn()} />);
    open(/Ship date/u);

    expect(screen.queryByRole("button", { name: "Clear dates" })).toBeNull();
    expect(await accessibilityViolations(document.body)).toEqual([]);
  });

  it("writes a range's days, and an open end as an ellipsis", (): void => {
    expect(formatGridDayRange({ from: "2026-11-01", to: "2026-11-19" })).toBe("Nov 1, 2026 – Nov 19, 2026");
    expect(formatGridDayRange({ from: "2026-11-01", to: null })).toBe("Nov 1, 2026 – …");
    expect(formatGridDayRange({ from: "not a day", to: null })).toBe("… – …");
  });
});
