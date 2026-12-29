import { describe, expect, it } from "vite-plus/test";

import { formatFilterDate } from "../../src/filters/filters-date";
import { buildFilterLabels, FILTER_MESSAGES_EN } from "../../src/filters/filters-messages";
import { negateFilterOperator } from "../../src/filters/filters-operators";
import {
  collectFilterIssues,
  createFilterGroup,
  createFilterQuery,
  createFilterRule,
  moveFilterNodeTo,
} from "../../src/filters/filters-query";
// The few edges of the filters no other test reaches.
import { formatMessage } from "../../src/i18n/message-format";

const NOW = new Date(2026, 2, 16, 12, 0, 0);
const DEFAULT_FILTER_LABELS = buildFilterLabels(FILTER_MESSAGES_EN, (message, values): string =>
  formatMessage("en", message, values),
);

describe("filter edges", () => {
  it("shows a date's time after the day", () => {
    expect(formatFilterDate({ date: "2026-03-16", time: "09:30" }, DEFAULT_FILTER_LABELS, NOW)).toMatch(/ 09:30$/u);
    expect(formatFilterDate({ date: "2026-03-16" }, DEFAULT_FILTER_LABELS, NOW)).not.toContain(":");
  });

  it("negates no operator by toggling the flag", () => {
    expect(negateFilterOperator(undefined, [], false)).toEqual({ operator: null, negated: true });
  });

  it("finds nothing wrong with a range in order", () => {
    const range = createFilterRule({ id: "r", path: ["price"], operator: "between", value: [1, 5] });
    expect(collectFilterIssues(createFilterQuery([range]), () => "range")).toEqual([]);
  });

  it("refuses to move a group into a group nested inside it, and moves it into an unrelated one", () => {
    const inner = createFilterGroup({
      id: "inner",
      rules: [createFilterRule({ id: "a", path: ["name"], operator: "is", value: "x" })],
    });
    const outer = createFilterGroup({ id: "outer", rules: [createFilterGroup({ id: "middle", rules: [inner] })] });
    const other = createFilterGroup({
      id: "other",
      rules: [createFilterRule({ id: "b", path: ["name"], operator: "is", value: "y" })],
    });
    const query = createFilterQuery([outer, other]);
    expect(moveFilterNodeTo(query, "outer", "inner", 0)).toBe(query);
    expect(moveFilterNodeTo(query, "outer", "other", 0)).not.toBe(query);
  });
});
