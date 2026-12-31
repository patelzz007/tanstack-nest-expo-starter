import { render, screen, within } from "@testing-library/react";
import type { ReactElement } from "react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { FeaturePreview } from "../../src/features/showcase/components/feature-preview";
import { ShowcaseApiReference } from "../../src/features/showcase/components/showcase-api-reference";
import { ShowcaseFeatures } from "../../src/features/showcase/components/showcase-features";
import { groupShowcaseResults } from "../../src/features/showcase/components/showcase-search";
import { SHOWCASE_FEATURE_INDEX } from "../../src/features/showcase/generated/feature-index";
import type { ApiEntry } from "../../src/features/showcase/showcase-api";
import { SHOWCASE_CATALOG_ORDER, SHOWCASE_FAMILIES, showcaseNeighbours } from "../../src/features/showcase/showcase-catalog";
import { loadShowcaseApi, loadShowcaseContent } from "../../src/features/showcase/showcase-docs-data";
import { docsOutlineOf } from "../../src/features/showcase/showcase-docs-screen";
import { extractDocOutline, slugifyHeading } from "../../src/features/showcase/utils/doc-outline";
import { anchorOf, apiAnchorOf } from "../../src/features/showcase/utils/showcase-anchor";
import { featureCountLabel } from "../../src/features/showcase/utils/showcase-labels";
import {
  buildShowcaseSearchEntries,
  foldForSearch,
  SHOWCASE_SEARCH_LIMIT,
  searchShowcase,
} from "../../src/features/showcase/utils/showcase-search-index";

const ENTRIES = buildShowcaseSearchEntries();

afterEach((): void => {
  vi.restoreAllMocks();
});

describe("showcase catalog", () => {
  it("lists each component once, under one family, with features", () => {
    const slugs = SHOWCASE_CATALOG_ORDER.map((item) => item.entry.slug);

    expect(new Set(slugs).size).toBe(slugs.length);
    expect(slugs).toHaveLength(SHOWCASE_FAMILIES.flatMap((family) => family.components).length);
    expect(slugs.filter((slug) => (SHOWCASE_FEATURE_INDEX.get(slug) ?? []).length === 0)).toEqual([]);
  });

  it("links each component to the one before and after it, with nothing past either end", () => {
    const [first, second, third] = SHOWCASE_CATALOG_ORDER;
    const last = SHOWCASE_CATALOG_ORDER.at(-1);

    expect(showcaseNeighbours(first?.entry.slug ?? "")).toEqual({ previous: undefined, next: second });
    expect(showcaseNeighbours(second?.entry.slug ?? "")).toEqual({ previous: first, next: third });
    expect(showcaseNeighbours(last?.entry.slug ?? "").next).toBeUndefined();
  });
});

describe("showcase search index", () => {
  it("folds case and accents", () => {
    expect(foldForSearch("Fenêtre ÉTÉ")).toBe("fenetre ete");
  });

  it("lists every component and feature once", () => {
    const features = [...SHOWCASE_FEATURE_INDEX.values()].reduce((sum, list) => sum + list.length, 0);

    expect(ENTRIES).toHaveLength(SHOWCASE_CATALOG_ORDER.length + features);
    expect(new Set(ENTRIES.map((entry) => entry.key)).size).toBe(ENTRIES.length);
    expect(buildShowcaseSearchEntries(SHOWCASE_CATALOG_ORDER, new Map())).toHaveLength(SHOWCASE_CATALOG_ORDER.length);
  });

  it("ranks title matches first and requires every word", () => {
    expect(searchShowcase(ENTRIES, "button").at(0)).toMatchObject({ kind: "component", title: "Button" });
    expect(searchShowcase(ENTRIES, "zzzz-no-such-thing")).toEqual([]);
    expect(searchShowcase(ENTRIES, "   ")).toEqual([]);
    expect(searchShowcase(ENTRIES, "a")).toHaveLength(SHOWCASE_SEARCH_LIMIT);
    expect(searchShowcase(ENTRIES, "a", 3)).toHaveLength(3);
    expect(groupShowcaseResults([])).toEqual([]);
    expect(groupShowcaseResults(searchShowcase(ENTRIES, "button")).map((group) => group.group)).toEqual([
      "Components",
      "Features",
    ]);
  });
});

describe("headings and anchors", () => {
  it("makes URL fragments from labels and names", () => {
    expect(anchorOf("Diagnostics & Actions")).toBe("diagnostics-actions");
    expect(apiAnchorOf("CodeBlockCopyButton")).toBe("api-code-block-copy-button");
    expect(slugifyHeading("Reading an API (`useApi`)")).toBe("reading-an-api-useapi");
    expect(slugifyHeading("!!!")).toBe("section");
    expect(featureCountLabel(1)).toBe("1 feature");
    expect(featureCountLabel(2)).toBe("2 features");
  });

  it("numbers repeated headings and outlines only sections and subsections", () => {
    expect(extractDocOutline("# Title\n\n## Setup\n\ntext\n\n### Setup\n\n#### Deep").map((heading) => heading.id)).toEqual([
      "setup",
      "setup-2",
    ]);
  });

  it("lists the API entries where their block sits", () => {
    const entry: ApiEntry = {
      name: "Thing",
      kind: "component",
      module: "@repo/ui/components/thing",
      description: "",
      props: [],
      inherits: [],
      signature: null,
    };
    const body = "## Before\n\n```showcase-api\n```\n\n## After";

    expect(docsOutlineOf(body, [entry]).map((heading) => heading.id)).toEqual(["before", "api-thing", "after"]);
    expect(docsOutlineOf("## Only", []).map((heading) => heading.id)).toEqual(["only"]);
  });
});

describe("docs data", () => {
  it("has nothing for an unknown component", async () => {
    await expect(loadShowcaseContent("no-such")).resolves.toBeNull();
    await expect(loadShowcaseApi("no-such")).resolves.toEqual([]);
  });

  it("refuses to show features for a component that has none", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});

    expect(() => render(<ShowcaseFeatures slug="no-such" />)).toThrow("no features");
  });
});

describe("API reference", () => {
  const base = { module: "@repo/ui/components/thing", inherits: [], signature: null, description: "", props: [] };

  it("says when there is nothing to document", () => {
    render(<ShowcaseApiReference entries={[]} />);

    expect(screen.getByText(/exports nothing beyond/)).toBeTruthy();
  });

  it("shows props with their defaults, signatures and what else a component accepts", () => {
    render(
      <ShowcaseApiReference
        entries={[
          { ...base, name: "Bare", kind: "component" },
          {
            ...base,
            name: "useThing",
            kind: "hook",
            description: "A **hook**.",
            signature: "useThing(): void",
          },
          {
            ...base,
            name: "Thing",
            kind: "component",
            inherits: ["HTML attributes"],
            props: [
              { name: "tone", type: "string", defaultValue: '"blue"', description: "The tone.", required: true },
              { name: "size", type: "number", defaultValue: null, description: "", required: false },
            ],
          },
        ]}
      />,
    );

    expect(screen.getByText("No props of its own.")).toBeTruthy();
    expect(screen.getByText("useThing(): void")).toBeTruthy();
    expect(screen.getByText("Also accepts: HTML attributes.")).toBeTruthy();
    const table = within(screen.getByRole("table", { name: "Thing props" }));
    expect(table.getByText('"blue"')).toBeTruthy();
    expect(table.getByText("size?")).toBeTruthy();
  });
});

describe("FeaturePreview", () => {
  it.each([
    ["an error", new Error("broken demo"), "Failed to render: broken demo"],
    ["another value", "plain failure", "Failed to render: plain failure"],
  ])("reports %s thrown by its example", async (_kind, thrown, message) => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});

    render(
      <FeaturePreview
        name="broken"
        render={(): ReactElement => {
          throw thrown;
        }}
      />,
    );

    expect(await screen.findByText(message)).toBeTruthy();
  });
});
