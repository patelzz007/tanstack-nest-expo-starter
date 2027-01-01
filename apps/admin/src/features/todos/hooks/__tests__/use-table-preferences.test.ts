import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import {
  DEFAULT_TABLE_PREFERENCES,
  parseTablePreferences,
  TABLE_PREFERENCES_KEY,
  type TablePreferences,
  useTablePreferences,
} from "../use-table-preferences";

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

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.restoreAllMocks();
});

describe("the kept choice of columns and density", () => {
  it.each([
    { name: "nothing", saved: null, read: DEFAULT_TABLE_PREFERENCES },
    { name: "what is not JSON", saved: "{", read: DEFAULT_TABLE_PREFERENCES },
    { name: "what is not a choice", saved: "[1]", read: DEFAULT_TABLE_PREFERENCES },
    {
      name: "a choice with a part that makes no sense",
      saved: JSON.stringify({ columnVisibility: { createdAt: false }, density: "tiny" }),
      read: { columnVisibility: { createdAt: false }, density: "default" },
    },
  ])("is read from $name", ({ saved, read }) => {
    expect(parseTablePreferences(saved)).toEqual(read);
  });

  it("is kept, and read back by every table that shows it", () => {
    const first = renderHook(() => useTablePreferences());
    const second = renderHook(() => useTablePreferences());
    expect(shown(first.result)).toEqual(DEFAULT_TABLE_PREFERENCES);

    const [, save] = first.result.current;
    act(() => save({ columnVisibility: { createdAt: false }, density: "compact" }));

    expect(shown(second.result)).toEqual({ columnVisibility: { createdAt: false }, density: "compact" });
    expect(localStorage.getItem(TABLE_PREFERENCES_KEY)).toBe('{"columnVisibility":{"createdAt":false},"density":"compact"}');
  });

  it("follows a choice made in another tab", () => {
    const { result } = renderHook(() => useTablePreferences());

    act(() => {
      localStorage.setItem(TABLE_PREFERENCES_KEY, JSON.stringify({ columnVisibility: {}, density: "spacious" }));
      window.dispatchEvent(new StorageEvent("storage", { key: TABLE_PREFERENCES_KEY }));
    });

    expect(shown(result).density).toBe("spacious");
  });

  it("lasts until the page is left where the browser refuses to keep it", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("Full", "QuotaExceededError");
    });
    const { result } = renderHook(() => useTablePreferences());

    act(() => keep(result)({ columnVisibility: {}, density: "compact" }));
    expect(shown(result).density).toBe("compact");

    vi.restoreAllMocks();
    act(() => keep(result)({ columnVisibility: {}, density: "spacious" }));
    expect(shown(result).density).toBe("spacious");
    expect(localStorage.getItem(TABLE_PREFERENCES_KEY)).toContain("spacious");
  });
});
