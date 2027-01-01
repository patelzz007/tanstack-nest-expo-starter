// The API the Spreadsheet examples read, faked: the budget, the quote and the stored lines the API serves, one page
// per query. The real API's sorting, filtering and search are tested in apps/api; this fake only orders the rows by
// the query's one sort, so an example's test can check that the sheet shows the server's order.
import type { GridPage, GridSort } from "@repo/contracts";
import type { BudgetLineRow, QuoteLineRow, StoredLineRow } from "@repo/contracts/showcase";
import { Suspense, type ReactElement, type ReactNode } from "react";

import { fakeShowcaseApi, type ShowcaseAnswer, type ShowcaseApiFake } from "../../../../../../test/showcase/fake-showcase-api";

export const BUDGET_ROWS: readonly BudgetLineRow[] = [
  { id: "b-1", item: "Laptops", category: "Hardware", quantity: 4, unitPrice: 5450 },
  { id: "b-2", item: "Monitors", category: "Hardware", quantity: 8, unitPrice: 1320 },
  { id: "b-3", item: "Design tool seats", category: "Software", quantity: 6, unitPrice: 640 },
  { id: "b-4", item: "Cloud hosting", category: "Services", quantity: 12, unitPrice: 910 },
  { id: "b-5", item: "Security audit", category: "Services", quantity: 1, unitPrice: 21_500 },
  { id: "b-6", item: "Team offsite", category: "Travel", quantity: 1, unitPrice: 15_800 },
  { id: "b-7", item: "Conference tickets", category: "Travel", quantity: 3, unitPrice: 3_690 },
  { id: "b-8", item: "Office chairs", category: "Hardware", quantity: 5, unitPrice: 1_150 },
];

export const QUOTE_ROWS: readonly QuoteLineRow[] = [
  { id: "q-1", item: "Laptops", quantity: 4, unitPrice: 5450, total: "=B1*C1" },
  { id: "q-2", item: "Monitors", quantity: 8, unitPrice: 1320, total: "=B2*C2" },
  { id: "q-3", item: "Docking stations", quantity: 4, unitPrice: 860, total: "=B3*C3" },
  { id: "q-4", item: "Cables", quantity: 12, unitPrice: 45, total: "" },
  { id: "q-5", item: "Subtotal", quantity: "=SUM(B1:B4)", unitPrice: "", total: "=SUM(D1:D4)" },
  { id: "q-6", item: "SST (8%)", quantity: "", unitPrice: "", total: "=ROUND(D5*0.08, 2)" },
  { id: "q-7", item: "Grand total", quantity: "", unitPrice: "", total: "=D5+D6" },
];

export const STORED_ROWS: readonly StoredLineRow[] = [
  { id: "b-1", item: "Laptops", quantity: 4, unitPrice: 5450, total: 21_800 },
  { id: "b-2", item: "Monitors", quantity: 8, unitPrice: 1320, total: 10_560 },
  { id: "b-3", item: "Design tool seats", quantity: 6, unitPrice: 640, total: 3840 },
];

/** The rows of each dataset the examples read. */
const DATASETS = new Map<string, readonly (BudgetLineRow | QuoteLineRow | StoredLineRow)[]>([
  ["budget-lines", BUDGET_ROWS],
  ["quote-lines", QUOTE_ROWS],
  ["stored-lines", STORED_ROWS],
]);

/** A row's value of `field` as text, so the fake can order any field. */
function textOf(row: BudgetLineRow | QuoteLineRow | StoredLineRow, field: string): string {
  return String(new Map(Object.entries(row)).get(field) ?? "");
}

/** How the fake orders two rows by `sort`: numbers by value, text by its letters. */
function compare(
  sort: GridSort,
): (left: BudgetLineRow | QuoteLineRow | StoredLineRow, right: BudgetLineRow | QuoteLineRow | StoredLineRow) => number {
  const sign = sort.direction === "asc" ? 1 : -1;
  return (left, right) => {
    const [a, b] = [textOf(left, sort.field), textOf(right, sort.field)];
    const numbers = Number(a) - Number(b);
    return sign * (Number.isNaN(numbers) ? a.localeCompare(b) : numbers);
  };
}

/** The page of a query: the dataset's rows in the query's one sort, the first `pageSize` of them. */
const answer: ShowcaseAnswer = ({ datasetId, query }): GridPage<BudgetLineRow | QuoteLineRow | StoredLineRow> | null => {
  const rows = DATASETS.get(datasetId);
  if (rows === undefined) return null;
  const [sort] = query.sorting;
  const ordered = sort === undefined ? rows : rows.toSorted(compare(sort));
  return { rows: ordered.slice(0, query.pagination.pageSize), total: rows.length, nextCursor: null };
};

/** The fake API of the Spreadsheet examples, with its record of the queries. */
export function sheetApi(): ShowcaseApiFake & { readonly Wrapper: (props: { readonly children: ReactNode }) => ReactElement } {
  const fake = fakeShowcaseApi(answer);
  /** The app's providers over the fake, under a Suspense boundary as the preview frame gives. */
  const Wrapper = ({ children }: { readonly children: ReactNode }): ReactElement => (
    <fake.Providers>
      <Suspense fallback={null}>{children}</Suspense>
    </fake.Providers>
  );
  return { ...fake, Wrapper };
}
