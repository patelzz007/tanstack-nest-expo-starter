// @vitest-environment node
// On the server the hook never reads the store: effects do not run there, so the HTML shows the defaults or the
// consumer's initial preferences, which is exactly what the first client render shows too. This runs in Node, not in a
// jsdom with its window removed.
import {
  createMemoryGridWarnings,
  createDefaultGridPreferences,
  createMemoryGridPreferencesStore,
  type GridPreferences,
  type GridPreferencesStore,
} from "@repo/ui-kit-logic";
import type * as React from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vite-plus/test";

import { useGridPreferences } from "../use-grid-preferences";

/** Renders the density, as a grid's toolbar would. */
function Probe(props: {
  readonly store: GridPreferencesStore;
  readonly initialPreferences?: GridPreferences;
}): React.JSX.Element {
  const { preferences, status } = useGridPreferences({
    scope: { gridId: "users" },
    columnIds: ["name"],
    store: props.store,
    initialPreferences: props.initialPreferences,
    warnings: createMemoryGridWarnings(),
  });
  return <span>{`${preferences.density ?? "grid-default"} ${status}`}</span>;
}

describe("useGridPreferences on the server", () => {
  it("renders the defaults without reading the store", () => {
    const store = createMemoryGridPreferencesStore([["users", '{"density":"compact"}']]);
    const get = vi.spyOn(store, "get");

    expect(renderToString(<Probe store={store} />)).toBe("<span>grid-default initial</span>");
    expect(get).not.toHaveBeenCalled();
  });

  it("renders the consumer's initial preferences, such as ones read from a cookie", () => {
    const initial = { ...createDefaultGridPreferences({ gridId: "users" }), density: "spacious" } satisfies GridPreferences;

    expect(renderToString(<Probe store={createMemoryGridPreferencesStore()} initialPreferences={initial} />)).toBe(
      "<span>spacious initial</span>",
    );
  });
});
