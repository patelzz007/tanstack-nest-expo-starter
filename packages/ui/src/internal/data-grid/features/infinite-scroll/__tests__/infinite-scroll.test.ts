import {
  DEFAULT_INFINITE_SCROLL_MARGIN,
  infiniteScroll,
} from "@repo/ui/internal/data-grid/features/infinite-scroll/infinite-scroll";
import { DEFAULT_INFINITE_SCROLL_LABELS } from "@repo/ui/internal/data-grid/features/infinite-scroll/infinite-scroll-labels";
import { describe, expect, it } from "vite-plus/test";

describe("infiniteScroll", () => {
  it("is the feature the DataTable appends pages for, and registers no TanStack part", () => {
    const feature = infiniteScroll();
    expect(feature.id).toBe("infiniteScroll");
    expect(feature.tableFeatures).toEqual({});
    expect(feature.config?.infiniteScroll).toEqual({
      margin: DEFAULT_INFINITE_SCROLL_MARGIN,
      labels: DEFAULT_INFINITE_SCROLL_LABELS,
    });
  });

  it("takes its margin, never below zero, and its copy", () => {
    expect(infiniteScroll({ margin: -5 }).config?.infiniteScroll?.margin).toBe(0);
    expect(infiniteScroll({ labels: { loadMore: "Plus" } }).config?.infiniteScroll?.labels.loadMore).toBe("Plus");
  });

  it("words the English copy", () => {
    expect([DEFAULT_INFINITE_SCROLL_LABELS.allLoaded(5), DEFAULT_INFINITE_SCROLL_LABELS.loaded(1)]).toEqual([
      "All 5 rows loaded",
      "1 more row loaded",
    ]);
  });
});
