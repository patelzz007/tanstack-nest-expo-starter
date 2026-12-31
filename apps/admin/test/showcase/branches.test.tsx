import { createMemoryHistory, createRootRoute, createRouter, RouterProvider, type AnyRoute } from "@tanstack/react-router";
import { act, render, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vite-plus/test";

import { Markdown } from "../../src/features/showcase/components/markdown";
import { ShowcaseFeatureList } from "../../src/features/showcase/components/showcase-feature-list";
import { formatMonthTooltipLabel } from "../../src/features/showcase/examples/chart/chart-example-format";
import { CodeBlock3Example } from "../../src/features/showcase/examples/code-block/code-block-3";
import { CodeBlock4Example } from "../../src/features/showcase/examples/code-block/code-block-4";
import { MessageScroller2Example } from "../../src/features/showcase/examples/message-scroller/message-scroller-2";
import { Progress4Example } from "../../src/features/showcase/examples/progress/progress-4";
import { SHOWCASE_CATALOG_ORDER, type ShowcaseCatalogItem } from "../../src/features/showcase/showcase-catalog";
import { ShowcaseComponentScreen } from "../../src/features/showcase/showcase-component-screen";
import type { ShowcaseOverview } from "../../src/features/showcase/showcase-content";
import { ShowcaseDocsScreen } from "../../src/features/showcase/showcase-docs-screen";
import { installJsdomUiShims } from "./jsdom-ui-shims";
import { UiKitTestProviders } from "./providers";
import { stubBrowser } from "./visit";

beforeAll((): void => {
  stubBrowser();
});

/** Renders `page` inside a router, so its links resolve. */
function renderRouted(page: () => ReactElement): void {
  const rootRoute: AnyRoute = createRootRoute({ component: page });
  const router = createRouter({ routeTree: rootRoute, history: createMemoryHistory({ initialEntries: ["/"] }) });
  render(<RouterProvider router={router} />, { wrapper: UiKitTestProviders });
}

function firstItem(): ShowcaseCatalogItem {
  const item = SHOWCASE_CATALOG_ORDER.at(0);
  if (item === undefined) throw new Error("the catalog is empty");
  return item;
}

/** Longer than any example takes to stream its reply. */
const STREAM_TICKS = 2_000;
const TICK_MS = 100;

describe("streaming examples", () => {
  installJsdomUiShims();

  afterEach((): void => {
    vi.useRealTimers();
  });

  it.each([
    ["code-block-3", CodeBlock3Example, "Complete"],
    ["code-block-4", CodeBlock4Example, "Generated responses may contain mistakes."],
    ["message-scroller-2", MessageScroller2Example, "Reply complete"],
  ])("%s streams to the end and stops", (_name, Example, ending) => {
    vi.useFakeTimers();
    render(<Example />, { wrapper: UiKitTestProviders });

    for (let tick = 0; tick < STREAM_TICKS && vi.getTimerCount() > 0; tick += 1) {
      act((): void => {
        vi.advanceTimersByTime(TICK_MS);
      });
    }

    expect(screen.getByText(ending)).toBeTruthy();
  });

  it("reaches the end of the simulated download and starts over", () => {
    vi.useFakeTimers();
    render(<Progress4Example />, { wrapper: UiKitTestProviders });
    const seen = new Set<string>();

    for (let tick = 0; tick < STREAM_TICKS; tick += 1) {
      act((): void => {
        vi.advanceTimersByTime(TICK_MS);
      });
      seen.add(screen.queryByText("Download complete!") === null ? "running" : "complete");
    }

    expect([...seen].toSorted()).toEqual(["complete", "running"]);
  });

  it("names the month and the sample year in a chart's tooltip header", () => {
    render(<div>{formatMonthTooltipLabel("May")}</div>);

    expect(screen.getByText(/^May \d{4}$/u)).toBeTruthy();
  });
});

describe("Markdown", () => {
  it("renders headings, links, lists, rules, notes and fences", async () => {
    renderRouted(() => (
      <Markdown
        source={[
          "# Stray title",
          "### Detail",
          "[documented](/components/button) [listed](/components/accordion) [missing](/components/no-such)",
          "[section](#detail) [site](https://example.com) `inline`",
          "1. one",
          "---",
          "> a note",
          "```\nplain\nfence\n```",
        ].join("\n\n")}
      />
    ));

    expect(await screen.findByRole("heading", { level: 2, name: "Stray title" })).toBeTruthy();
    expect(screen.getByRole("heading", { level: 3, name: "Detail" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "documented" }).getAttribute("href")).toBe("/components/button");
    expect(screen.getByRole("link", { name: "listed" }).getAttribute("href")).toBe("/components/accordion");
    expect(screen.queryByRole("link", { name: "missing" })).toBeNull();
    expect(screen.getByRole("link", { name: "section" }).getAttribute("target")).toBeNull();
    expect(screen.getByRole("link", { name: "site" }).getAttribute("target")).toBe("_blank");
    expect(screen.getByRole("link", { name: "Sign in to copy" }).getAttribute("href")).toBe("/auth/login");
  });
});

describe("pages with parts missing", () => {
  const overview: ShowcaseOverview = { whenToUse: ["a"], whenNotToUse: ["b"], notes: [], body: "Body text", faq: [] };

  it("leaves the guidance out of a component without an overview", async () => {
    renderRouted(() => <ShowcaseComponentScreen item={firstItem()} overview={null} />);

    expect(await screen.findByRole("heading", { level: 1 })).toBeTruthy();
    expect(screen.queryByRole("region", { name: "When to use" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Frequently asked questions" })).toBeNull();
  });

  it("leaves the notes out when there are none", async () => {
    renderRouted(() => <ShowcaseComponentScreen item={firstItem()} overview={overview} />);

    expect(await screen.findByRole("region", { name: "When to use" })).toBeTruthy();
    expect(screen.queryByRole("region", { name: "Notes" })).toBeNull();
  });

  it("skips an example block that names no example", async () => {
    renderRouted(() => (
      <ShowcaseDocsScreen
        item={firstItem()}
        docs={{ body: "## Use\n\n```showcase-example\nno-such\n```", examples: [] }}
        apiEntries={[]}
      />
    ));

    expect(await screen.findByRole("heading", { level: 2, name: "Use" })).toBeTruthy();
    expect(screen.queryByRole("figure")).toBeNull();
  });

  it("has no do and don't section without guidelines", () => {
    render(<ShowcaseFeatureList features={[]} guidelines={[]} />, { wrapper: UiKitTestProviders });

    expect(screen.queryByRole("heading", { name: /Do and don/u })).toBeNull();
  });
});
