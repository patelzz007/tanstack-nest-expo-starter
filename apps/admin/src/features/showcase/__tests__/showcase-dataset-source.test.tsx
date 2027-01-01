// @vitest-environment jsdom
import type { ShowcaseDatasetMeta } from "@repo/contracts";
import { TeamMemberRowSchema } from "@repo/contracts/showcase";
import { render, renderHook, screen, waitFor } from "@testing-library/react";
import * as React from "react";
import { describe, expect, it } from "vite-plus/test";

import { fakeShowcaseApi, NO_ROWS } from "../../../../test/showcase/fake-showcase-api";
import {
  useShowcaseDatasetFacets,
  useShowcaseDatasetMeta,
  useShowcaseDatasetRowsForAnalytics,
  useShowcaseDatasetSource,
  useShowcaseRowCommands,
  type ShowcaseRowChangeInput,
} from "../application/showcase-dataset-source";

const META: ShowcaseDatasetMeta = {
  id: "risk-register",
  rowId: "id",
  total: 12,
  fields: [],
  scenario: {
    id: "risk-register",
    number: "22",
    title: "Risk Register",
    catalogue: "advanced",
    entry: "DataTable",
    preset: "records",
  },
  columns: [],
  kpis: [{ id: "open", value: 7 }],
  workbook: null,
};

interface CloseRisk {
  readonly type: "close";
  readonly commandId: string;
  readonly rowId: string;
}

/** The change a close makes; a row named "none" makes none. */
const closeRoute = (command: CloseRisk): readonly ShowcaseRowChangeInput[] | null =>
  command.rowId === "none"
    ? null
    : [{ datasetId: "risk-register", rowId: command.rowId, changes: { status: "closed" }, version: 1 }];

describe("the showcase's datasets over the API", () => {
  it("read a dataset's pages and counts its values", async () => {
    const fake = fakeShowcaseApi(NO_ROWS, {
      facets: ({ request }) => ({ facets: request.fields.map((field) => ({ field, values: [], otherCount: 0 })) }),
    });
    const { result } = renderHook(
      () => ({
        source: useShowcaseDatasetSource("team-members", TeamMemberRowSchema),
        facets: useShowcaseDatasetFacets("team-members"),
      }),
      { wrapper: fake.Providers },
    );

    expect(await result.current.facets.facets({ match: { filter: null, search: "" }, fields: ["status"] }, {})).toMatchObject({
      ok: true,
    });
    expect(fake.facets.at(0)?.datasetId).toBe("team-members");
    expect(result.current.source.capabilities.sorting).toBe(true);
  });

  it("change a row through the API, and refuse a command the example cannot carry out", async () => {
    const fake = fakeShowcaseApi(NO_ROWS, { change: ({ rowId }) => (rowId === "RSK-9" ? "CONFLICT" : { rowId, version: 2 }) });
    const { result } = renderHook(() => useShowcaseRowCommands(closeRoute), { wrapper: fake.Providers });

    expect(await result.current.execute({ type: "close", commandId: "c1", rowId: "RSK-1" }, {})).toEqual({
      kind: "applied",
      commandId: "c1",
    });
    expect(fake.changes.at(0)).toEqual({
      datasetId: "risk-register",
      rowId: "RSK-1",
      change: { changes: { status: "closed" }, version: 1 },
    });
    expect(await result.current.execute({ type: "close", commandId: "c2", rowId: "RSK-9" }, {})).toMatchObject({
      kind: "conflict",
    });
    expect(await result.current.execute({ type: "close", commandId: "c3", rowId: "none" }, {})).toMatchObject({
      kind: "rejected",
    });
  });

  it("read a grouped example's rows at once, until the analytics track wires it", async () => {
    const member = { id: "MEM-1", name: "Aina", initials: "AI", email: "aina@example.com", company: "Orthavi", department: "Design", team: "Brand", role: "Researcher", country: "Malaysia", countryCode: "MY", flag: "🇲🇾", status: "active", presence: "away", balance: 1, transactions: 1, joinedAt: 1, lastActiveAt: 1, bio: "Bio." };
    const fake = fakeShowcaseApi(() => ({ rows: [member], total: 1, nextCursor: null }));
    /** Shows the names it read. */
    function Names(): React.JSX.Element {
      return <p>{useShowcaseDatasetRowsForAnalytics("team-members", TeamMemberRowSchema).map(({ name }) => name).join()}</p>;
    }
    render(
      <React.Suspense fallback="waiting">
        <Names />
      </React.Suspense>,
      { wrapper: fake.Providers },
    );

    expect(await screen.findByText("Aina")).toBeDefined();
    expect(fake.asked.at(0)?.query.pagination).toEqual({ kind: "offset", pageIndex: 0, pageSize: 1000 });
  });

  it("wait for a dataset's description before rendering it", async () => {
    const fake = fakeShowcaseApi(NO_ROWS, { meta: (id) => (id === "risk-register" ? META : null) });
    /** Shows the dataset's row count. */
    function Total(): React.JSX.Element {
      return <p>{`${String(useShowcaseDatasetMeta("risk-register").total)} risks`}</p>;
    }
    render(
      <React.Suspense fallback="waiting">
        <Total />
      </React.Suspense>,
      { wrapper: fake.Providers },
    );

    expect(screen.getByText("waiting")).toBeDefined();
    await waitFor((): void => {
      expect(screen.getByText("12 risks")).toBeDefined();
    });
  });
});
