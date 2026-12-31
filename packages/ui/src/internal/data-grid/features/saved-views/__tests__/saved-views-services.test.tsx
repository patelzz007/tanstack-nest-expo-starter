// @vitest-environment jsdom
// The browser defaults: views, filters and preferences kept in localStorage unless a store is given, services made
// once per grid, person and port, ids that are version 4 UUIDs on any page, and preferences read only after mount.
import {
  createDefaultGridPreferences,
  createMemoryGridPreferencesStore,
  createMemoryGridWarnings,
  serializeGridPreferences,
} from "@repo/ui-kit-logic";
import {
  browserGridIds,
  randomGridId,
  type SavedGridServiceOptions,
  useDataTablePreferences,
  useSavedFiltersService,
  useSavedViewsService,
} from "@repo/ui/internal/data-grid/features/saved-views/saved-views-services";
import { act, render, renderHook, screen, waitFor } from "@testing-library/react";
import type * as React from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const SNAPSHOT = {
  query: { sorting: [], filters: [], globalSearch: "" },
  layout: { columns: { order: [], widths: {}, visibility: {}, pinning: { start: [], end: [] } }, density: null },
  grouping: [],
};

afterEach(() => {
  localStorage.clear();
});

describe("randomGridId", () => {
  it("makes a version 4 UUID from the bytes it is given, and from the browser's crypto by default", () => {
    expect(randomGridId((bytes) => bytes.fill(255))).toBe("ffffffff-ffff-4fff-bfff-ffffffffffff");
    expect(randomGridId((bytes) => bytes.fill(0))).toBe("00000000-0000-4000-8000-000000000000");
    expect(randomGridId()).toMatch(UUID);
    expect(browserGridIds.next()).toMatch(UUID);
    expect(browserGridIds.next()).not.toBe(browserGridIds.next());
  });
});

describe("useSavedViewsService and useSavedFiltersService", () => {
  it("keep views and filters in localStorage by default, beside the preferences", async () => {
    const { result } = renderHook(() => useSavedViewsService({ gridId: "deals" }));
    await expect(result.current.execute({ type: "create-saved-view", name: "Mine", snapshot: SNAPSHOT })).resolves.toMatchObject({
      ok: true,
    });
    expect(localStorage.getItem("datatable:v2:default:deals#saved-views")).toContain('"name":"Mine"');
    const filters = renderHook(() => useSavedFiltersService({ gridId: "deals", userId: "u-1" }));
    await filters.result.current.execute({ type: "save-saved-filter", name: "Milk", filter: null, search: "milk" });
    expect(localStorage.getItem("datatable:v2:default:deals#user=u-1#saved-filters")).toContain('"name":"Milk"');
  });

  it("use the ports they are given, and make a service again only when the grid, the person or a port changes", async () => {
    const store = createMemoryGridPreferencesStore();
    const options: SavedGridServiceOptions = {
      gridId: "deals",
      store,
      clock: { now: (): number => 7 },
      ids: { next: (): string => "fixed" },
      warnings: createMemoryGridWarnings(),
    };
    const views = renderHook((props: SavedGridServiceOptions) => useSavedViewsService(props), { initialProps: options });
    const first = views.result.current;
    views.rerender({ ...options });
    expect(views.result.current).toBe(first);
    await expect(first.execute({ type: "create-saved-view", name: "Mine", snapshot: SNAPSHOT })).resolves.toEqual({
      ok: true,
      viewId: "fixed",
    });
    await expect(first.get("fixed")).resolves.toMatchObject({ createdAt: 7 });
    views.rerender({ ...options, gridId: "orders" });
    expect(views.result.current).not.toBe(first);
    const filters = renderHook((props: SavedGridServiceOptions) => useSavedFiltersService(props), { initialProps: options });
    const before = filters.result.current;
    filters.rerender({ ...options });
    expect(filters.result.current).toBe(before);
    filters.rerender({ ...options, store: createMemoryGridPreferencesStore() });
    expect(filters.result.current).not.toBe(before);
  });
});

/** Shows the density the preferences hold, as a toolbar would. */
function Density(props: { readonly withStore?: boolean }): React.JSX.Element {
  const store = createMemoryGridPreferencesStore([
    ["users", serializeGridPreferences({ ...createDefaultGridPreferences({ gridId: "users" }), density: "spacious" })],
  ]);
  const { preferences } = useDataTablePreferences({
    scope: { gridId: "users" },
    columnIds: ["name"],
    warnings: createMemoryGridWarnings(),
    ...(props.withStore === true ? { store } : {}),
  });
  return <span>{preferences.density ?? "grid-default"}</span>;
}

describe("useDataTablePreferences", () => {
  it("reads localStorage after mount by default, so the server and the first render show the defaults", async () => {
    localStorage.setItem(
      "datatable:v2:default:users",
      serializeGridPreferences({ ...createDefaultGridPreferences({ gridId: "users" }), density: "compact" }),
    );
    const html = renderToString(<Density />);
    expect(html).toBe("<span>grid-default</span>");
    const host = document.createElement("div");
    host.innerHTML = html;
    document.body.append(host);
    const errors = vi.spyOn(console, "error").mockImplementation((): void => undefined);
    await act(async () => {
      hydrateRoot(host, <Density />);
    });
    await waitFor(() => expect(host).toHaveTextContent("compact"));
    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();
    host.remove();
  });

  it("reads the store it is given instead", async () => {
    render(<Density withStore />);
    expect(await screen.findByText("spacious")).toBeInTheDocument();
  });
});
