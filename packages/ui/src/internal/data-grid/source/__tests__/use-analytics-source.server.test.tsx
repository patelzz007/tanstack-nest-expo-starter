// @vitest-environment node
// A server render of a grouped view over the API: it waits for the port's preload, so the HTML carries the groups and
// the browser, hydrating, does not ask for them again. This runs in Node, as the admin's server does.
import type { GridAnalyticsRequest, GridAnalyticsResult } from "@repo/contracts";
import { gridOk, type GridAnalyticsPort } from "@repo/ui-kit-logic";
import type * as React from "react";
import { prerender } from "react-dom/static";
import { describe, expect, it } from "vite-plus/test";

import { useAnalyticsSource } from "../use-analytics-source";

const REQUEST: GridAnalyticsRequest = {
  kind: "groups",
  match: { filter: null, search: "" },
  levels: [{ field: "done", sort: [] }],
  measures: [],
  rowSorting: [],
  grandTotal: false,
  expansion: { default: "collapsed", except: [] },
  pageSizes: [50],
  groupPageSizes: [],
  cursors: [],
};

const ANSWER: GridAnalyticsResult<string> = {
  kind: "groups",
  rowCount: 3,
  childCount: 2,
  total: null,
  idField: "id",
  children: { kind: "groups", groups: [], nextCursor: null },
};

/** A port whose cache fills when preloaded, and which counts its preloads and loads. */
function preloadingPort(): GridAnalyticsPort<string> & { preloads(): number; loads(): number } {
  let held: GridAnalyticsResult<string> | null = null;
  let preloads = 0;
  let loads = 0;
  let waiting: Promise<void> | null = null;
  return {
    analyse: async () => {
      loads += 1;
      return gridOk(ANSWER);
    },
    peek: (): GridAnalyticsResult<string> | null => held,
    preload: (): PromiseLike<void> | null => {
      if (held !== null) return null;
      if (waiting !== null) return waiting;
      preloads += 1;
      waiting = new Promise<void>((resolve: () => void): void => {
        setTimeout((): void => {
          held = ANSWER;
          resolve();
        }, 5);
      });
      return waiting;
    },
    preloads: (): number => preloads,
    loads: (): number => loads,
  };
}

/** Prints what the read side holds. */
function Probe(props: {
  readonly port: GridAnalyticsPort<string>;
  readonly request: GridAnalyticsRequest | null;
}): React.JSX.Element {
  const result = useAnalyticsSource(props.port, props.request);
  return <output>{`${result.status}:${String(result.answer?.kind === "groups" ? result.answer.rowCount : "none")}`}</output>;
}

/** The HTML a server sends once everything it waits for has come. */
async function htmlOf(element: React.JSX.Element): Promise<string> {
  const { prelude } = await prerender(element);
  return new Response(prelude).text();
}

describe("useAnalyticsSource on the server", () => {
  it("waits for the answer the port preloads, once, and renders it without loading it again", async () => {
    const port = preloadingPort();

    expect(await htmlOf(<Probe port={port} request={REQUEST} />)).toContain("ready:3");
    expect(port.preloads()).toBe(1);
    expect(port.loads()).toBe(0);
  });

  it("waits for nothing before there is a request", async () => {
    const port = preloadingPort();

    expect(await htmlOf(<Probe port={port} request={null} />)).toContain("idle:none");
    expect(port.preloads()).toBe(0);
  });
});
