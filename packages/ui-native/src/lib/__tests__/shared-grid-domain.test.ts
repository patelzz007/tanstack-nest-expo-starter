// The cross-platform boundary (spec §7, Phase 12): the shared data grid domain in @repo/ui-kit-logic, and the wire
// contract it parses with (@repo/contracts' grid schemas), load and run under the native kit's Jest, with no DOM, and
// inside a Hermes-like runtime that lacks the array methods and Intl services Hermes lacks.
import {
  createArrayGridQueryPort,
  createDefaultGridPreferences,
  createGridQuery,
  createMemoryGridPreferencesStore,
  createMemoryGridWarnings,
  createSelectionScope,
  CurrencyFormatSpecSchema,
  findAggregate,
  formatCurrencyValue,
  formatInstantValue,
  formatNumberValue,
  formatPercentageValue,
  formatResultText,
  groupRows,
  handleGridPreferencesCommand,
  iso4217CurrencyMinorUnitLookup,
  loadGridPreferences,
  Money,
  NumberFormatSpecSchema,
  parseTsvClipboard,
  PercentageFormatSpecSchema,
  planBulkAction,
  resolveCurrencyUnit,
  selectAllMatchingInScope,
  selectionScopeCount,
  toggleSelectionScopeRow,
  writeTsvClipboard,
  type AggregateValue,
  type FormatResult,
  type GridMeasure,
} from "@repo/ui-kit-logic";

import { hasDom, withHermesRuntime } from "../../../test/hermes-runtime";

/** One sale of the made-up dataset, amounts in sen. */
interface Sale {
  readonly id: string;
  readonly region: string;
  readonly amount: string;
}

const SALES: readonly Sale[] = [
  { id: "s1", region: "Selangor", amount: "120.50" },
  { id: "s2", region: "Penang", amount: "80.00" },
  { id: "s3", region: "Selangor", amount: "10.25" },
  { id: "s4", region: "Johor", amount: "45.00" },
];

const AMOUNT: GridMeasure<Sale> = { id: "amount", kind: "decimal", read: (sale) => sale.amount };

/** A result's text, or `<none>`. */
function text(result: FormatResult): string {
  return formatResultText(result, "<none>");
}

/** An aggregate as text. */
function decimalText(value: AggregateValue | undefined): string {
  return value?.kind === "decimal" ? value.value.toString() : String(value?.kind);
}

describe("the shared data grid domain under React Native's Jest", () => {
  it("runs where there is no DOM", () => {
    expect(hasDom()).toBe(false);
  });

  it("formats money in minor units, numbers, percentages and instants in the viewer's zone, on Hermes's Intl", () => {
    const written = withHermesRuntime(() => ({
      money: text(formatCurrencyValue(123_450, "MYR", CurrencyFormatSpecSchema.parse({}), "en-MY")),
      refund: text(formatCurrencyValue(-500, "MYR", CurrencyFormatSpecSchema.parse({ negative: "parentheses" }), "en-MY")),
      yen: text(formatCurrencyValue(1234, "JPY", CurrencyFormatSpecSchema.parse({}), "en-MY")),
      zero: text(formatNumberValue(-0.001, NumberFormatSpecSchema.parse({}), "en-MY")),
      percent: text(formatPercentageValue(12.5, PercentageFormatSpecSchema.parse({}), "en-MY")),
      kualaLumpur: text(
        formatInstantValue(Date.UTC(2026, 11, 31, 17), "dateTime", { locale: "en-MY", timeZone: "Asia/Kuala_Lumpur" }),
      ),
      newYork: text(
        formatInstantValue(Date.UTC(2026, 11, 31, 17), "dateTime", { locale: "en-MY", timeZone: "America/New_York" }),
      ),
    }));

    expect(written).toEqual({
      money: "RM 1,234.50",
      refund: "(RM 5.00)",
      yen: "JP¥1,234",
      zero: "0",
      percent: "12.5%",
      kualaLumpur: "1 Jan 2027, 01:00",
      newYork: "31 Dec 2026, 12:00",
    });
  });

  it("groups, aggregates, allocates money and reads the clipboard without the array methods Hermes lacks", () => {
    const result = withHermesRuntime(() => {
      const grouped = groupRows(SALES, {
        levels: [{ field: "region", key: (sale) => sale.region }],
        measures: [{ measure: AMOUNT, aggregations: [{ aggregator: "sum" }, { aggregator: "median" }] }],
      });
      const unit = resolveCurrencyUnit("MYR", iso4217CurrencyMinorUnitLookup);
      const total = unit.ok ? Money.parse("10.00", unit.value) : unit;
      const shares = total.ok ? total.value.allocate([1, 1, 1]) : total;
      return {
        regions: grouped.groups.map((group) => `${group.key.kind === "value" ? group.key.value : group.key.kind}`),
        selangor: decimalText(findAggregate(grouped.groups.at(-1)?.aggregates ?? [], "amount", "sum")),
        median: decimalText(findAggregate(grouped.total.aggregates, "amount", "median")),
        shares: shares.ok ? shares.value.map((share) => share.toDecimalString()) : [],
        pasted: parseTsvClipboard(
          writeTsvClipboard([
            ["a", "b\tc"],
            ["1", "2"],
          ]),
        ).cells,
      };
    });

    expect(result).toEqual({
      regions: ["Johor", "Penang", "Selangor"],
      selangor: "130.75",
      median: "62.5",
      shares: ["3.34", "3.33", "3.33"],
      pasted: [
        ["a", "b\tc"],
        ["1", "2"],
      ],
    });
  });

  it("parses a grid query with the wire contract and selects rows by scope", () => {
    const query = createGridQuery({
      sorting: [{ field: "amount", direction: "desc", nulls: "last" }],
      filter: {
        kind: "group",
        combinator: "and",
        children: [{ kind: "condition", field: "region", operator: "eq", value: "Penang" }],
      },
      search: "",
      pagination: { kind: "offset", pageIndex: 0, pageSize: 20 },
      grouping: [],
    });
    const refused = createGridQuery({
      sorting: [],
      filter: null,
      search: "",
      pagination: { kind: "offset", pageIndex: -1, pageSize: 0 },
      grouping: [],
    });
    const picked = toggleSelectionScopeRow(createSelectionScope("sales"), "s2");
    const everything = selectAllMatchingInScope(picked, { total: 4, loadedRowCount: 4 });

    expect(query.ok).toBe(true);
    expect(refused.ok).toBe(false);
    expect(selectionScopeCount(picked)).toBe(1);
    expect(planBulkAction(everything)?.confirmation).toEqual({ queryKey: "sales", count: 4 });
  });

  it("loads a page through the read port and keeps preferences through the store port", async () => {
    const port = createArrayGridQueryPort(SALES);
    const query = createGridQuery({
      sorting: [],
      filter: null,
      search: "",
      pagination: { kind: "offset", pageIndex: 1, pageSize: 3 },
      grouping: [],
    });
    const page = query.ok ? await port.load(query.value, {}) : query;
    const dependencies = { store: createMemoryGridPreferencesStore(), warnings: createMemoryGridWarnings() };
    const saved = await handleGridPreferencesCommand(dependencies, {
      type: "save-grid-preferences",
      preferences: { ...createDefaultGridPreferences({ gridId: "sales" }), density: "compact" },
    });
    const loaded = await loadGridPreferences(dependencies, { gridId: "sales" }, ["region", "amount"]);

    expect(page.ok ? page.value.rows.map((sale) => sale.id) : []).toEqual(["s4"]);
    expect(saved).toEqual({ ok: true });
    expect(loaded?.density).toBe("compact");
    expect(dependencies.warnings.list()).toEqual([]);
  });
});
