import type { GridFilterGroup, GridQuery } from "@repo/contracts";
import { act, renderHook } from "@testing-library/react-native";

import { createFakeGridPort, fakePage } from "../../../test/fake-grid-port";
import { dataGridQueryOf, type DataGridServerState, useDataGridSource } from "../data-grid-source";

const STATE: DataGridServerState = { sorting: [{ id: "name", desc: true }], pagination: { pageIndex: 2, pageSize: 10 } };
const ACTIVE: GridFilterGroup = {
  kind: "group",
  combinator: "and",
  children: [{ kind: "condition", field: "status", operator: "eq", value: "active" }],
};

/** Lets the loads that are ready settle. */
async function flush(): Promise<void> {
  await act(async (): Promise<void> => {
    await Promise.resolve();
  });
}

describe("dataGridQueryOf", () => {
  it("is the grid's sort and numbered page, with no filter, search or grouping", () => {
    expect(dataGridQueryOf(STATE)).toEqual({
      sorting: [{ field: "name", direction: "desc", nulls: "last" }],
      filter: null,
      search: "",
      pagination: { kind: "offset", pageIndex: 2, pageSize: 10 },
      grouping: [],
    });
  });

  it("carries the caller's filter, the trimmed search and a cursor page, fields mapped by the caller", () => {
    const query = dataGridQueryOf({ ...STATE, filter: ACTIVE, globalFilter: "  ada ", cursor: "c1" }, (id) => `${id}Field`);

    expect(query).toEqual(
      expect.objectContaining({
        sorting: [{ field: "nameField", direction: "desc", nulls: "last" }],
        filter: ACTIVE,
        search: "ada",
        pagination: { kind: "cursor", cursor: "c1", pageSize: 10 },
      }),
    );
  });
});

describe("useDataGridSource", () => {
  it("reads the grid's page once per query, however often the grid renders", async () => {
    const port = createFakeGridPort<string>(() => fakePage(["ada", "alan"], 12));
    const { result, rerender } = await renderHook(
      ({ state }: { readonly state: DataGridServerState }) => useDataGridSource(port, state),
      {
        initialProps: { state: STATE },
      },
    );
    await flush();

    expect(result.current).toEqual(expect.objectContaining({ rows: ["ada", "alan"], total: 12, status: "ready" }));
    await rerender({ state: { ...STATE } });
    await flush();
    expect(port.queries).toHaveLength(1);

    await rerender({ state: { ...STATE, globalFilter: "ada" } });
    await flush();
    expect(port.queries.map((query: GridQuery): string => query.search)).toEqual(["", "ada"]);
  });

  it("grows one list over cursor pages", async () => {
    const port = createFakeGridPort<string>((query) =>
      query.pagination.kind === "cursor" && query.pagination.cursor === null
        ? fakePage(["a"], null, "c1")
        : fakePage(["b"], null, null),
    );
    const first: DataGridServerState = { ...STATE, cursor: null };
    const { result, rerender } = await renderHook(
      ({ state }: { readonly state: DataGridServerState }) => useDataGridSource(port, state),
      {
        initialProps: { state: first },
      },
    );
    await flush();
    expect(result.current.nextCursor).toBe("c1");

    await rerender({ state: { ...first, cursor: "c1" } });
    await flush();
    expect(result.current.rows).toEqual(["a", "b"]);
  });
});
