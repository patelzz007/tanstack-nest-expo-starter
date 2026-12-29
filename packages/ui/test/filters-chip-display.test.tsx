import { defaultFilterValueText } from "@repo/ui/components/filters/filters-chip";
import { DEFAULT_FILTER_LABELS } from "@repo/ui/components/filters/filters-i18n";
import { createFilterQuery, createFilterRule } from "@repo/ui/components/filters/filters-query";
import type { FilterOperator, FilterOption } from "@repo/ui/components/filters/filters-types";
// @vitest-environment jsdom
// How a chip reads its value and path. A "no" reads as the kit's false label and a stored date as a date, not as
// "[object Object]". A path longer than the chip may draw collapses into an ellipsis.
import { cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { FiltersHarness, stubFiltersDom } from "./filters.fixtures";

const LABELS = DEFAULT_FILTER_LABELS;
const IS: FilterOperator = { value: "is", label: "is" };

beforeEach((): void => {
  stubFiltersDom();
});

afterEach((): void => {
  cleanup();
  vi.unstubAllGlobals();
});

function noOption(): FilterOption | undefined {
  return undefined;
}

describe("defaultFilterValueText", () => {
  it("reads a no as the false label and a stored date as a date", (): void => {
    expect(defaultFilterValueText(false, IS, noOption, LABELS, undefined, false)).toBe(LABELS.booleanFalse);
    const date = defaultFilterValueText({ date: "2024-01-15" }, IS, noOption, LABELS, undefined, false);
    expect(date).toContain("2024");
    expect(date).not.toContain("object");
  });
});

describe("chip path", () => {
  it("collapses a path longer than the chip may draw", (): void => {
    const query = createFilterQuery([
      createFilterRule({ id: "e", path: ["owner", "email"], operator: "contains", value: "ann" }),
    ]);
    const { container } = render(<FiltersHarness initialQuery={query} pathCollapse="start" maxPathSegments={1} />);
    expect(container.querySelector("[data-slot=filter-path-ellipsis]")?.textContent).toBe("…");
  });
});
