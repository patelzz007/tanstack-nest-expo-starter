import { gridPreferencesKey } from "@repo/ui-kit-logic";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { DEFAULT_TABLE_PREFERENCES, TODOS_GRID_ID, type TablePreferences, useTablePreferences } from "../use-table-preferences";

/** What `renderHook` holds of the hook. */
interface Rendered {
  readonly current: readonly [TablePreferences, (next: TablePreferences) => void];
}

/** What a hook shows. */
function shown({ current }: Rendered): TablePreferences {
  const [preferences] = current;
  return preferences;
}

/** The function that keeps a new choice. */
function keep({ current }: Rendered): (next: TablePreferences) => void {
  const [, save] = current;
  return save;
}

/** The grid's preferences document as this browser keeps it, under the store's prefix and the grid's key. */
function stored(): string {
  const key = gridPreferencesKey({ gridId: TODOS_GRID_ID, userId: null });
  return Object.keys(localStorage)
    .filter((entry): boolean => entry.endsWith(key))
    .map((entry): string => localStorage.getItem(entry) ?? "")
    .join("");
}

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.restoreAllMocks();
});

describe("the kept choice of columns and density", () => {
  it("starts from every column at the usual density", () => {
    const { result } = renderHook(() => useTablePreferences());

    expect(shown(result)).toEqual(DEFAULT_TABLE_PREFERENCES);
  });

  it("is kept in the grid's preferences document, and read back after a reload", async () => {
    const first = renderHook(() => useTablePreferences());
    act(() => keep(first.result)({ columnVisibility: { createdAt: false }, density: "compact" }));
    expect(shown(first.result)).toEqual({ columnVisibility: { createdAt: false }, density: "compact" });
    await waitFor(() => expect(stored()).toContain('"density":"compact"'));
    first.unmount();

    const second = renderHook(() => useTablePreferences());
    await waitFor(() => expect(shown(second.result)).toEqual({ columnVisibility: { createdAt: false }, density: "compact" }));
  });

  it("drops a column the table no longer has, and keeps the rest", async () => {
    const first = renderHook(() => useTablePreferences());
    act(() => keep(first.result)({ columnVisibility: { createdAt: false, gone: false }, density: "spacious" }));
    await waitFor(() => expect(stored()).toContain("spacious"));
    first.unmount();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);

    const second = renderHook(() => useTablePreferences());
    await waitFor(() => expect(shown(second.result).density).toBe("spacious"));
    expect(shown(second.result).columnVisibility).toEqual({ createdAt: false });
    expect(warn).toHaveBeenCalled();
  });
});
