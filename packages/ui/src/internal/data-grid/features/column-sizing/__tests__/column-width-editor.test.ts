import { createGridWidthEditorStore } from "@repo/ui/internal/data-grid/features/column-sizing/column-width-editor";
import { describe, expect, it, vi } from "vite-plus/test";

describe("createGridWidthEditorStore", () => {
  it("keeps one open column per grid and tells its listeners of each change", () => {
    const store = createGridWidthEditorStore();
    const listener = vi.fn();
    const stop = store.subscribe(listener);
    expect(store.openColumn("a")).toBeNull();
    store.open("a", "name");
    store.open("b", "age");
    expect(store.openColumn("a")).toBe("name");
    store.open("a", "city");
    expect(store.openColumn("a")).toBe("city");
    expect(store.openColumn("b")).toBe("age");
    store.close("a");
    expect(store.openColumn("a")).toBeNull();
    expect(listener).toHaveBeenCalledTimes(4);
    store.close("a");
    expect(listener).toHaveBeenCalledTimes(4);
    stop();
    store.close("b");
    expect(listener).toHaveBeenCalledTimes(4);
    expect(store.openColumn("b")).toBeNull();
  });
});
