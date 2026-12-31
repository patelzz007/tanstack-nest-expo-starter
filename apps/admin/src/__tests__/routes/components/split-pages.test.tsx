// A component with many heavy examples (the data table) splits its page: one route per group of examples.
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeAll, describe, expect, it, vi } from "vite-plus/test";

import { installJsdomUiShims } from "../../../../test/showcase/jsdom-ui-shims";
import { stubBrowser, visit } from "../../../../test/showcase/visit";
import { SHOWCASE_FEATURE_INDEX, SHOWCASE_FEATURE_PARTS } from "../../../features/showcase/generated/feature-index";
import { showcasePartOf } from "../../../features/showcase/showcase-component-screen";
import * as docsData from "../../../features/showcase/showcase-docs-data";
import { buildShowcaseSearchEntries } from "../../../features/showcase/utils/showcase-search-index";

vi.mock("../../../features/showcase/showcase-docs-data", { spy: true });

beforeAll((): void => {
  stubBrowser();
});

/** A generous wait: a page loads its examples on demand. */
const LOADS = { timeout: 15_000 };

const PARTS = SHOWCASE_FEATURE_PARTS.get("data-table") ?? [];

function groupLinks(): HTMLElement {
  return screen.getByRole("navigation", { name: "DataTable example groups" });
}

function featureHeadings(): string[] {
  return screen
    .getAllByRole("heading", { level: 3 })
    .map((heading): string => heading.textContent)
    .filter((title): boolean => (SHOWCASE_FEATURE_INDEX.get("data-table") ?? []).some((feature) => feature.label === title));
}

function labelsOf(part: string): string[] {
  return (SHOWCASE_FEATURE_INDEX.get("data-table") ?? [])
    .filter((feature): boolean => feature.part === part)
    .map((feature): string => feature.label);
}

describe("split pages", () => {
  installJsdomUiShims();

  it("puts every data table example on exactly one of its parts", () => {
    const features = SHOWCASE_FEATURE_INDEX.get("data-table") ?? [];

    expect(PARTS.map((part) => part.id)).toContain("row-structure");
    expect(PARTS.flatMap((part) => labelsOf(part.id))).toHaveLength(features.length);
    expect(showcasePartOf("data-table", "row-structure")?.label).toBe("Row structure");
    expect(showcasePartOf("button", "row-structure")).toBeUndefined();
  });

  it("links a search result for a feature to the part it sits on", () => {
    const entries = buildShowcaseSearchEntries();

    expect(entries.find((entry) => entry.title === "Detail Panel")?.part).toBe("row-structure");
    expect(entries.find((entry) => entry.title === "Soft Wrap")?.part).toBeUndefined();
  });

  it("shows one group's examples, with the Do and Don't pairs on the first group only", async () => {
    const router = visit("/components/data-table/basics");

    await screen.findByRole("heading", { name: /Do.+Don.t/iu }, LOADS);
    expect(featureHeadings()).toEqual(labelsOf("basics"));
    expect(document.title).toBe("DataTable: Basics | TanStack Nest Expo Starter admin");
    expect(within(groupLinks()).getByRole("link", { name: "Basics" }).getAttribute("aria-current")).toBe("page");

    await userEvent.click(within(groupLinks()).getByRole("link", { name: "Acting on rows" }));

    await waitFor(() => expect(router.state.location.pathname).toBe("/components/data-table/acting-on-rows"));
    await waitFor(() => expect(featureHeadings()).toEqual(labelsOf("acting-on-rows")), LOADS);
    expect(screen.queryByRole("heading", { name: /Do.+Don.t/iu })).toBeNull();
    expect(within(groupLinks()).getByRole("link", { name: "All examples" }).getAttribute("href")).toBe("/components/data-table");
  });

  it("opens a feature picked from the search on its part", async () => {
    const router = visit("/components");
    await screen.findByRole("heading", { name: "Components" });

    fireEvent.change(screen.getByRole("combobox", { name: "Search components and features" }), {
      target: { value: "detail panel datatable" },
    });
    fireEvent.click(await screen.findByRole("option", { name: /^Detail Panel/u }));

    await waitFor(() => expect(router.state.location.pathname).toBe("/components/data-table/row-structure"));
    expect(router.state.location.hash).toBe("detail-panel");
  });

  it("links a docs example to the part it runs on", async () => {
    visit("/components/data-table/docs");

    const links = await screen.findAllByRole("link", { name: "View it live" }, LOADS);

    expect(links.every((link) => /\/components\/data-table\/[\w-]+#/u.test(link.getAttribute("href") ?? ""))).toBe(true);
  });

  it("shows a part without an overview while the component has none", async () => {
    vi.mocked(docsData.loadShowcaseContent).mockResolvedValueOnce(null);

    visit("/components/data-table/basics");

    await screen.findByRole("heading", { name: "Examples" }, LOADS);
    expect(screen.queryByRole("heading", { name: "Frequently asked questions" })).toBeNull();
  });

  it.each(["/components/data-table/no-such-part", "/components/button/basics", "/components/no-such/basics"])(
    "has no page at %s",
    async (path) => {
      visit(path);

      expect(await screen.findByRole("heading", { name: "404" })).toBeTruthy();
      cleanup();
    },
  );
});
