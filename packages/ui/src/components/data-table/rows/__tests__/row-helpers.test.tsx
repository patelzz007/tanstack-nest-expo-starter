import { DataTableRowProps } from "@repo/ui/components/data-table/rows/data-table-row-props";
import { createGridTableStores, type GridTableStore, useGridTableStore } from "@repo/ui/components/data-table/rows/table-store";
import { act, render, screen } from "@testing-library/react";
import * as React from "react";
import { describe, expect, it, vi } from "vite-plus/test";

/** A feature's stores of a count, one per table. */
interface CountStores {
  of(table: object): GridTableStore<number>;
}

/** Reads one table's count. */
function Count({ table, stores }: { readonly table: object; readonly stores: CountStores }): React.JSX.Element {
  return <output>{useGridTableStore(stores.of(table))}</output>;
}

/** A feature's stores of a count. */
function makeStores(): CountStores {
  return createGridTableStores<number>(() => 0);
}

describe("DataTableRowProps", () => {
  it("merges its props into the row's element, through other wrappers, keeping the element's own values", () => {
    const ref = React.createRef<HTMLTableRowElement>();
    const onClick = vi.fn();
    const inner = vi.fn();
    render(
      <table>
        <tbody>
          <DataTableRowProps aria-busy className="outer" style={{ opacity: 0.5 }} onClick={onClick} ref={ref}>
            <DataTableRowProps data-level="2" title="inner">
              <tr className="own" title="own" onClick={inner}>
                <td>cell</td>
              </tr>
            </DataTableRowProps>
          </DataTableRowProps>
        </tbody>
      </table>,
    );
    const row = screen.getByRole("row");
    expect(ref.current).toBe(row);
    expect(row).toHaveAttribute("aria-busy", "true");
    expect(row).toHaveAttribute("data-level", "2");
    expect(row).toHaveAttribute("title", "own");
    expect(row).toHaveClass("outer", "own");
    expect(row).toHaveStyle({ opacity: "0.5" });
    act(() => row.click());
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(inner).toHaveBeenCalledTimes(1);
  });
});

describe("createGridTableStores", () => {
  it("keeps one store per table, telling its readers of each change until they leave", () => {
    const stores = makeStores();
    const first = {};
    const second = {};
    expect(stores.of(first)).toBe(stores.of(first));
    const { unmount } = render(
      <>
        <Count table={first} stores={stores} />
        <Count table={second} stores={stores} />
      </>,
    );
    act(() => stores.of(first).update((count: number) => count + 2));
    expect(screen.getAllByRole("status").map((output) => output.textContent)).toEqual(["2", "0"]);
    unmount();
    stores.of(first).update((count: number) => count + 1);
    expect(stores.of(first).get()).toBe(3);
  });
});
