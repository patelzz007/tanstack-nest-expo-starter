import { dataStateMessage, useDataStateAnnouncement } from "@repo/ui/components/data-table/table/data-state-announcement";
import { DEFAULT_GRID_LABELS, type GridDataStatus } from "@repo/ui/internal/data-grid/grid-runtime";
import { createInitialGridState } from "@repo/ui/internal/data-grid/grid-state";
import { renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";

/** A read port's status of `kind`. */
function status(kind: GridDataStatus["kind"], error: string | null = null): GridDataStatus {
  return { kind, error, total: null, stale: false, server: kind !== "local", nextCursor: null, retry: vi.fn() };
}

const labels = DEFAULT_GRID_LABELS;
const plain = createInitialGridState();

describe("what the grid says about its rows", () => {
  it("says a first load, a failure, and a load that found nothing", () => {
    expect(dataStateMessage(status("loading"), 0, labels, plain)).toBe("Loading rows");
    expect(dataStateMessage(status("error", "Server down"), 0, labels, plain)).toBe("Server down");
    expect(dataStateMessage(status("error", " "), 3, labels, plain)).toBe("The rows could not be loaded");
    expect(dataStateMessage(status("ready"), 0, labels, plain)).toBe("No rows");
  });

  it("stays quiet on rows, a refresh, local rows, and an empty result a search or a filter says itself", () => {
    expect(dataStateMessage(status("ready"), 2, labels, plain)).toBeNull();
    expect(dataStateMessage(status("refreshing"), 0, labels, plain)).toBeNull();
    expect(dataStateMessage(status("local"), 0, labels, plain)).toBeNull();
    expect(dataStateMessage(status("ready"), 0, labels, createInitialGridState({ globalFilter: "zz" }))).toBeNull();
    expect(
      dataStateMessage(status("ready"), 0, labels, createInitialGridState({ columnFilters: [{ id: "a", value: "b" }] })),
    ).toBeNull();
  });

  it("says each message once, and takes the last back when it no longer holds", () => {
    const announce = vi.fn();
    const withdraw = vi.fn();
    const initialProps: { readonly message: string | null } = { message: null };
    const { rerender } = renderHook(
      ({ message }: { readonly message: string | null }) => useDataStateAnnouncement(message, { announce, withdraw }),
      { initialProps },
    );
    expect(announce).not.toHaveBeenCalled();
    rerender({ message: "Loading rows" });
    rerender({ message: "Loading rows" });
    expect(announce.mock.calls).toEqual([["Loading rows"]]);
    rerender({ message: null });
    expect(withdraw.mock.calls).toEqual([["Loading rows"]]);
    rerender({ message: "Server down" });
    expect(announce.mock.calls).toEqual([["Loading rows"], ["Server down"]]);
  });
});
