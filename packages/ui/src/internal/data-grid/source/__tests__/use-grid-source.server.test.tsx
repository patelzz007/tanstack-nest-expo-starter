// @vitest-environment node
// A server render of a table that reads the API: it waits for the port's preload, so the HTML carries the rows (the
// owner's "every component SSR'd by default"). This runs in Node, as the admin's server does.
import type { GridPage, GridQuery } from "@repo/contracts";
import { gridErr, gridOk, type GridQueryPort } from "@repo/ui-kit-logic";
import type * as React from "react";
import { prerender } from "react-dom/static";
import { describe, expect, it } from "vite-plus/test";

import { useGridSource } from "../use-grid-source";

const QUERY: GridQuery = {
  sorting: [],
  filter: null,
  search: "",
  pagination: { kind: "offset", pageIndex: 0, pageSize: 2 },
  grouping: [],
};

const CAPABILITIES = { sorting: true, filtering: true, search: true, grouping: false, totals: true };

/** A port whose cache fills when preloaded, and which counts its preloads and loads. */
function preloadingPort(rows: readonly string[] | null): GridQueryPort<string> & { preloads(): number } {
  let held: GridPage<string> | null = null;
  let tried = false;
  let preloads = 0;
  let waiting: Promise<void> | null = null;
  return {
    capabilities: CAPABILITIES,
    load: async () =>
      rows === null
        ? gridErr({ code: "unavailable", message: "offline" })
        : gridOk({ rows: [...rows], total: 2, nextCursor: null }),
    peek: () => held,
    preload: () => {
      if (held !== null || tried) return null;
      if (waiting !== null) return waiting;
      preloads += 1;
      waiting = new Promise<void>((resolve) => {
        setTimeout(() => {
          tried = true;
          held = rows === null ? null : { rows: [...rows], total: 2, nextCursor: null };
          resolve();
        }, 5);
      });
      return waiting;
    },
    preloads: () => preloads,
  };
}

/** Prints what the read side holds. */
function Probe(props: {
  readonly port: GridQueryPort<string>;
  readonly accumulate?: boolean;
  readonly settled?: boolean;
}): React.JSX.Element {
  const result = useGridSource(props.port, QUERY, { accumulate: props.accumulate ?? false, settled: props.settled ?? true });
  return <output>{`${result.status}:${result.rows.join(",")}`}</output>;
}

/** The HTML a server sends once everything it waits for has come. */
async function htmlOf(element: React.JSX.Element): Promise<string> {
  const { prelude } = await prerender(element);
  return new Response(prelude).text();
}

describe("useGridSource on the server", () => {
  it("waits for the page the port preloads, once, and renders its rows", async () => {
    const port = preloadingPort(["a", "b"]);

    expect(await htmlOf(<Probe port={port} />)).toContain("ready:a,b");
    expect(port.preloads()).toBe(1);
  });

  it("renders the loading state when the read failed, for the browser to load", async () => {
    expect(await htmlOf(<Probe port={preloadingPort(null)} />)).toContain("loading:");
  });

  it("does not wait for a stand-in query, which the table replaces before it commits", async () => {
    const port = preloadingPort(["a", "b"]);

    expect(await htmlOf(<Probe port={port} settled={false} />)).toContain("loading:");
    expect(port.preloads()).toBe(0);
  });

  it("does not wait for a table that appends pages, which never peeks", async () => {
    const port = preloadingPort(["a", "b"]);

    expect(await htmlOf(<Probe port={port} accumulate />)).toContain("loading:");
    expect(port.preloads()).toBe(0);
  });
});
