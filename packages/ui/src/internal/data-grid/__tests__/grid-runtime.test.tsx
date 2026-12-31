import { createGridEventBus, createMemoryGridWarnings } from "@repo/ui-kit-logic";
import { render, renderHook } from "@testing-library/react";
import * as React from "react";
import { describe, expect, it, vi } from "vite-plus/test";

import { selectionScopeModel } from "../features/selection/selection-model";
import { DEFAULT_GRID_LABELS, gridErrorMessage, GridRuntimeProvider, useGridRuntime, type GridRuntime } from "../grid-runtime";
import { createInitialGridState } from "../grid-state";

describe("gridErrorMessage", () => {
  it("says the port's message, or the core copy when it is missing or blank", () => {
    const data = fakeRuntime().data;
    expect(gridErrorMessage({ ...data, error: "Down" }, DEFAULT_GRID_LABELS)).toBe("Down");
    expect(gridErrorMessage({ ...data, error: " " }, DEFAULT_GRID_LABELS)).toBe(DEFAULT_GRID_LABELS.error);
    expect(gridErrorMessage(data, DEFAULT_GRID_LABELS)).toBe(DEFAULT_GRID_LABELS.error);
  });
});

describe("useGridRuntime", () => {
  it("throws outside a grid", () => {
    vi.spyOn(console, "error").mockImplementation((): void => undefined);
    expect(() => renderHook(() => useGridRuntime())).toThrow("A data grid part was rendered outside a DataTable.");
  });

  it("reads the runtime its provider gives", () => {
    const runtime = { id: "grid-1" } satisfies Partial<GridRuntime>;
    /** Shows the runtime's id. */
    function Probe(): React.JSX.Element {
      return <output>{useGridRuntime().id}</output>;
    }
    const full: GridRuntime = { ...fakeRuntime(), ...runtime };
    const { container } = render(
      <GridRuntimeProvider runtime={full}>
        <Probe />
      </GridRuntimeProvider>,
    );
    expect(container.textContent).toBe("grid-1");
  });
});

/** A runtime with inert parts, for tests that read one field. */
function fakeRuntime(): GridRuntime {
  return {
    id: "",
    state: createInitialGridState(),
    update: (): void => undefined,
    features: { has: (): boolean => false, list: () => [], disabled: () => [] },
    config: {},
    events: createGridEventBus(),
    warnings: createMemoryGridWarnings(),
    labels: DEFAULT_GRID_LABELS,
    data: { kind: "local", error: null, total: 0, stale: false, server: false, nextCursor: null, retry: (): void => undefined },
    selection: selectionScopeModel,
    queryKey: "",
    query: { sorting: [], filter: null, search: "", pagination: { kind: "offset", pageIndex: 0, pageSize: 10 }, grouping: [] },
    announce: (): void => undefined,
    reveal: (): void => undefined,
  };
}
