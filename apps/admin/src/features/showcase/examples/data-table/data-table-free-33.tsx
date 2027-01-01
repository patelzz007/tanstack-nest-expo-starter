import { createSelectionScope } from "@repo/ui-kit-logic";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@repo/ui/components/card";
import {
  analyticsCell,
  columnPinning,
  DataTable,
  pagination,
  rowSelection,
  sorting,
  type ColumnPinningLabels,
  type DataTableColumnDef,
  type DataTableFeature,
  type DataTablePaginationLabels,
  type GridLabels,
  type GridRowSelection,
  type GridState,
  type RowSelectionLabels,
  type SortingLabels,
} from "@repo/ui/components/data-table";
import {
  cellRenderer,
  DataTableCellFormatProvider,
  type StatusCellOption,
} from "@repo/ui/components/data-table-cells/data-table-cells";
import { Skeleton } from "@repo/ui/components/skeleton";
import { ToggleGroup, ToggleGroupItem } from "@repo/ui/components/toggle-group";
import { UiKitLanguageProvider } from "@repo/ui/components/ui-kit-labels-provider";
import * as React from "react";
import { z } from "zod";

import { orderManagementDataset, SAMPLE_CURRENCY, type OrderRow } from "@/features/showcase/sample-data/data-grid";

/** One of the grid's languages: the kit's English, Malay and Simplified Chinese packs. */
export type OrderLanguage = "en" | "ms" | "zh-Hans";

/** The grid's languages, in the toggle's order. */
export const ORDER_LANGUAGES: readonly OrderLanguage[] = ["en", "ms", "zh-Hans"];

/** Reads a toggle value as one of the grid's languages. */
const OrderLanguageSchema: z.ZodType<OrderLanguage> = z.enum(["en", "ms", "zh-Hans"]);

/** Everything the grid says in one language: its own words, the columns' and the statuses', and the cells' locale. */
export interface OrderCopy {
  /** The language's name on its toggle, in that language. */
  readonly name: string;
  /** The locale the cells write money and dates in. */
  readonly locale: string;
  readonly title: string;
  readonly description: string;
  readonly table: string;
  readonly columns: {
    readonly order: string;
    readonly customer: string;
    readonly destination: string;
    readonly status: string;
    readonly placed: string;
    readonly total: string;
  };
  readonly statuses: Readonly<Record<OrderRow["status"], string>>;
  readonly grid: GridLabels;
  readonly sorting: SortingLabels;
  readonly pagination: DataTablePaginationLabels;
  readonly rowSelection: RowSelectionLabels;
  readonly columnPinning: ColumnPinningLabels;
}

const ENGLISH: OrderCopy = {
  name: "English",
  locale: "en-MY",
  title: "Orders",
  description: "Every built-in word of the table, the columns and the cells follow the language picked.",
  table: "Orders",
  columns: {
    order: "Order",
    customer: "Customer",
    destination: "Destination",
    status: "Status",
    placed: "Placed",
    total: "Total",
  },
  statuses: {
    placed: "Placed",
    paid: "Paid",
    packed: "Packed",
    shipped: "Shipped",
    delivered: "Delivered",
    cancelled: "Cancelled",
  },
  grid: {
    empty: "No orders",
    noResults: "No orders match",
    loading: "Loading orders",
    refreshing: "Updating orders",
    stale: "Showing earlier results while the new ones load",
    error: "The orders could not be loaded",
    retry: "Try again",
    columnMenu: (column: string): string => `Options for ${column}`,
  },
  sorting: {
    sortHint: "Sort",
    priority: (priority: number, count: number): string => `sort ${String(priority)} of ${String(count)}`,
    sorted: (label: string, direction: "asc" | "desc"): string =>
      `Sorted by ${label}, ${direction === "asc" ? "ascending" : "descending"}`,
    cleared: (label: string): string => `${label} is no longer sorted`,
  },
  pagination: {
    navigation: "Pages",
    rowsPerPage: "Rows per page",
    firstPage: "First page",
    previousPage: "Previous page",
    nextPage: "Next page",
    lastPage: "Last page",
    range: (from: number, to: number, total: number | null): string =>
      `${String(from)}–${String(to)} of ${total === null ? "many" : String(total)}`,
    pageRows: (count: number): string => `${String(count)} ${count === 1 ? "order" : "orders"} on this page`,
    page: (page: number, pageCount: number | null): string =>
      pageCount === null ? `Page ${String(page)}` : `Page ${String(page)} of ${String(pageCount)}`,
    rows: (from: number, to: number): string => `Orders ${String(from)}–${String(to)}`,
    pageSizeChanged: (pageSize: number): string => `${String(pageSize)} orders per page, page 1`,
  },
  rowSelection: {
    column: "Select",
    selectRow: (row: string): string => `Select order ${row}`,
    selectPage: "Select every order on this page",
    pageSelected: (count: number): string => `All ${String(count)} orders on this page are selected.`,
    selectAllMatching: (total: number | null): string =>
      total === null ? "Select every matching order" : `Select all ${String(total)} matching orders`,
    allMatchingSelected: (count: number | null): string =>
      count === null ? "Every matching order is selected." : `${String(count)} matching orders are selected.`,
    clearSelection: "Clear selection",
    selectedCount: (count: number | null): string =>
      count === null ? "Every matching order selected" : `${String(count)} selected`,
    cleared: "Selection cleared",
  },
  columnPinning: {
    pinStart: "Pin to start",
    pinEnd: "Pin to end",
    unpin: "Unpin",
    pinned: (column: string, side: "start" | "end"): string => `${column} pinned to the ${side}`,
    unpinned: (column: string): string => `${column} unpinned`,
  },
};

const MALAY: OrderCopy = {
  name: "Bahasa Melayu",
  locale: "ms-MY",
  title: "Pesanan",
  description: "Setiap perkataan jadual, lajur dan sel mengikut bahasa yang dipilih.",
  table: "Pesanan",
  columns: {
    order: "Pesanan",
    customer: "Pelanggan",
    destination: "Destinasi",
    status: "Status",
    placed: "Dibuat",
    total: "Jumlah",
  },
  statuses: {
    placed: "Dibuat",
    paid: "Dibayar",
    packed: "Dibungkus",
    shipped: "Dihantar",
    delivered: "Diterima",
    cancelled: "Dibatalkan",
  },
  grid: {
    empty: "Tiada pesanan",
    noResults: "Tiada pesanan yang sepadan",
    loading: "Memuatkan pesanan",
    refreshing: "Mengemas kini pesanan",
    stale: "Menunjukkan hasil terdahulu sementara hasil baharu dimuatkan",
    error: "Pesanan tidak dapat dimuatkan",
    retry: "Cuba lagi",
    columnMenu: (column: string): string => `Pilihan untuk ${column}`,
  },
  sorting: {
    sortHint: "Isih",
    priority: (priority: number, count: number): string => `isihan ${String(priority)} daripada ${String(count)}`,
    sorted: (label: string, direction: "asc" | "desc"): string =>
      `Diisih mengikut ${label}, ${direction === "asc" ? "menaik" : "menurun"}`,
    cleared: (label: string): string => `${label} tidak lagi diisih`,
  },
  pagination: {
    navigation: "Halaman",
    rowsPerPage: "Baris setiap halaman",
    firstPage: "Halaman pertama",
    previousPage: "Halaman sebelumnya",
    nextPage: "Halaman seterusnya",
    lastPage: "Halaman terakhir",
    range: (from: number, to: number, total: number | null): string =>
      `${String(from)}–${String(to)} daripada ${total === null ? "banyak" : String(total)}`,
    pageRows: (count: number): string => `${String(count)} pesanan pada halaman ini`,
    page: (page: number, pageCount: number | null): string =>
      pageCount === null ? `Halaman ${String(page)}` : `Halaman ${String(page)} daripada ${String(pageCount)}`,
    rows: (from: number, to: number): string => `Pesanan ${String(from)}–${String(to)}`,
    pageSizeChanged: (pageSize: number): string => `${String(pageSize)} pesanan setiap halaman, halaman 1`,
  },
  rowSelection: {
    column: "Pilih",
    selectRow: (row: string): string => `Pilih pesanan ${row}`,
    selectPage: "Pilih semua pesanan pada halaman ini",
    pageSelected: (count: number): string => `Semua ${String(count)} pesanan pada halaman ini dipilih.`,
    selectAllMatching: (total: number | null): string =>
      total === null ? "Pilih semua pesanan yang sepadan" : `Pilih semua ${String(total)} pesanan yang sepadan`,
    allMatchingSelected: (count: number | null): string =>
      count === null ? "Semua pesanan yang sepadan dipilih." : `${String(count)} pesanan yang sepadan dipilih.`,
    clearSelection: "Kosongkan pilihan",
    selectedCount: (count: number | null): string =>
      count === null ? "Semua pesanan yang sepadan dipilih" : `${String(count)} dipilih`,
    cleared: "Pilihan dikosongkan",
  },
  columnPinning: {
    pinStart: "Semat di awal",
    pinEnd: "Semat di akhir",
    unpin: "Nyahsemat",
    pinned: (column: string, side: "start" | "end"): string => `${column} disemat di ${side === "start" ? "awal" : "akhir"}`,
    unpinned: (column: string): string => `${column} dinyahsemat`,
  },
};

const CHINESE: OrderCopy = {
  name: "中文",
  locale: "zh-Hans-MY",
  title: "订单",
  description: "表格的内置文字、列名和单元格都会跟随所选语言。",
  table: "订单",
  columns: {
    order: "订单",
    customer: "客户",
    destination: "目的地",
    status: "状态",
    placed: "下单时间",
    total: "总额",
  },
  statuses: {
    placed: "已下单",
    paid: "已付款",
    packed: "已打包",
    shipped: "已发货",
    delivered: "已送达",
    cancelled: "已取消",
  },
  grid: {
    empty: "没有订单",
    noResults: "没有符合条件的订单",
    loading: "正在加载订单",
    refreshing: "正在更新订单",
    stale: "新结果加载期间显示之前的结果",
    error: "无法加载订单",
    retry: "重试",
    columnMenu: (column: string): string => `${column}的选项`,
  },
  sorting: {
    sortHint: "排序",
    priority: (priority: number, count: number): string => `第 ${String(priority)} 个排序，共 ${String(count)} 个`,
    sorted: (label: string, direction: "asc" | "desc"): string => `已按${label}${direction === "asc" ? "升序" : "降序"}排序`,
    cleared: (label: string): string => `已取消按${label}排序`,
  },
  pagination: {
    navigation: "分页",
    rowsPerPage: "每页行数",
    firstPage: "第一页",
    previousPage: "上一页",
    nextPage: "下一页",
    lastPage: "最后一页",
    range: (from: number, to: number, total: number | null): string =>
      `第 ${String(from)}–${String(to)} 条，共 ${total === null ? "多" : String(total)} 条`,
    pageRows: (count: number): string => `本页 ${String(count)} 个订单`,
    page: (page: number, pageCount: number | null): string =>
      pageCount === null ? `第 ${String(page)} 页` : `第 ${String(page)} 页，共 ${String(pageCount)} 页`,
    rows: (from: number, to: number): string => `订单 ${String(from)}–${String(to)}`,
    pageSizeChanged: (pageSize: number): string => `每页 ${String(pageSize)} 个订单，第 1 页`,
  },
  rowSelection: {
    column: "选择",
    selectRow: (row: string): string => `选择订单 ${row}`,
    selectPage: "选择本页所有订单",
    pageSelected: (count: number): string => `已选择本页全部 ${String(count)} 个订单。`,
    selectAllMatching: (total: number | null): string =>
      total === null ? "选择所有符合条件的订单" : `选择全部 ${String(total)} 个符合条件的订单`,
    allMatchingSelected: (count: number | null): string =>
      count === null ? "已选择所有符合条件的订单。" : `已选择 ${String(count)} 个符合条件的订单。`,
    clearSelection: "清除选择",
    selectedCount: (count: number | null): string => (count === null ? "已选择所有符合条件的订单" : `已选择 ${String(count)} 个`),
    cleared: "已清除选择",
  },
  columnPinning: {
    pinStart: "固定在开头",
    pinEnd: "固定在末尾",
    unpin: "取消固定",
    pinned: (column: string, side: "start" | "end"): string => `${column}已固定在${side === "start" ? "开头" : "末尾"}`,
    unpinned: (column: string): string => `${column}已取消固定`,
  },
};

/** Each language's copy. */
export const ORDER_COPY: Readonly<Record<OrderLanguage, OrderCopy>> = { en: ENGLISH, ms: MALAY, "zh-Hans": CHINESE };

/** The orders, the same on every render. */
const ORDERS: readonly OrderRow[] = orderManagementDataset.rows().toArray();

/** An order's id, which the table addresses the row by. */
function getOrderId(order: OrderRow): string {
  return order.id;
}

/** The statuses of `copy`, each in its tone. */
function statusOptions(copy: OrderCopy): readonly StatusCellOption[] {
  return [
    { value: "placed", label: copy.statuses.placed, tone: "neutral" },
    { value: "paid", label: copy.statuses.paid, tone: "info" },
    { value: "packed", label: copy.statuses.packed, tone: "info" },
    { value: "shipped", label: copy.statuses.shipped, tone: "warning" },
    { value: "delivered", label: copy.statuses.delivered, tone: "success" },
    { value: "cancelled", label: copy.statuses.cancelled, tone: "danger" },
  ];
}

/** The columns in `copy`'s words. */
function columnsOf(copy: OrderCopy): readonly DataTableColumnDef<OrderRow>[] {
  return [
    { accessorKey: "id", header: copy.columns.order, meta: { label: copy.columns.order }, size: 130 },
    { accessorKey: "customer", header: copy.columns.customer, meta: { label: copy.columns.customer }, size: 200 },
    { accessorKey: "destination", header: copy.columns.destination, meta: { label: copy.columns.destination }, size: 170 },
    {
      accessorKey: "status",
      header: copy.columns.status,
      meta: { label: copy.columns.status },
      size: 130,
      cell: analyticsCell(cellRenderer<OrderRow, "status">("status", { options: statusOptions(copy) })),
    },
    {
      accessorKey: "placedAt",
      header: copy.columns.placed,
      meta: { label: copy.columns.placed },
      size: 150,
      cell: analyticsCell(cellRenderer<OrderRow, "date">("date", {})),
    },
    {
      accessorKey: "total",
      header: copy.columns.total,
      meta: { label: copy.columns.total, align: "end" },
      size: 140,
      cell: analyticsCell(cellRenderer<OrderRow, "currency">("currency", { currency: SAMPLE_CURRENCY })),
    },
  ];
}

/** The features with `copy`'s words. */
function featuresOf(copy: OrderCopy): readonly DataTableFeature[] {
  return [
    rowSelection({ labels: copy.rowSelection }),
    sorting({ multi: false, labels: copy.sorting }),
    columnPinning({ labels: copy.columnPinning }),
    pagination({ pageSizes: [5, 10, 25], labels: copy.pagination }),
  ];
}

/** A language's columns and features. */
interface OrderTable {
  readonly columns: readonly DataTableColumnDef<OrderRow>[];
  readonly features: readonly DataTableFeature[];
}

/** The columns and features of `copy`. */
function tableOf(copy: OrderCopy): OrderTable {
  return { columns: columnsOf(copy), features: featuresOf(copy) };
}

/** Each language's columns and features, built once: a table reads its feature list on its first render. */
const TABLES: Readonly<Record<OrderLanguage, OrderTable>> = {
  en: tableOf(ENGLISH),
  ms: tableOf(MALAY),
  "zh-Hans": tableOf(CHINESE),
};

/** Five orders a page. A new language starts again on the first page; the order and the ticks stay. */
const INITIAL_STATE: Partial<GridState> = { pagination: { kind: "offset", pageIndex: 0, pageSize: 5 } };

/** The table while a language pack downloads: the shape of the rows, so the card does not jump. */
function LoadingRows(): React.JSX.Element {
  return (
    <div className="flex flex-col gap-2" aria-hidden="true">
      <Skeleton className="h-8 w-full" />
      <Skeleton className="h-8 w-full" />
      <Skeleton className="h-8 w-full" />
    </div>
  );
}

/**
 * Free example 33: orders with ticks, sorting, pinning and pages, in English, Malay or Simplified Chinese. The toggle
 * swaps every built-in word of the table (the pager, the sort and selection announcements, the header menu), the
 * column headers and the statuses, the cells' own words from the kit's language pack, and the locale money and dates
 * are written in. The order and the ticks stay as they were; the pager starts again on the first page.
 */
export function DataTableFree33Example(): React.JSX.Element {
  const [language, setLanguage] = React.useState<OrderLanguage>("en");
  const [sortingState, setSorting] = React.useState<GridState["sorting"]>([]);
  const [selection, setSelection] = React.useState<GridRowSelection>((): GridRowSelection => createSelectionScope(""));
  const copy = ORDER_COPY[language];
  const table = TABLES[language];

  const handleLanguageChange = React.useCallback((values: string[]): void => {
    const next = OrderLanguageSchema.safeParse(values.at(0));
    if (next.success) {
      setLanguage(next.data);
    }
  }, []);

  return (
    <Card className="w-full" lang={language}>
      <CardHeader>
        <CardTitle>{copy.title}</CardTitle>
        <CardDescription>{copy.description}</CardDescription>
        <CardAction>
          <ToggleGroup
            variant="outline"
            size="sm"
            value={[language]}
            onValueChange={handleLanguageChange}
            aria-label="Grid language"
          >
            {ORDER_LANGUAGES.map((option) => (
              <ToggleGroupItem key={option} value={option} lang={option}>
                {ORDER_COPY[option].name}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </CardAction>
      </CardHeader>
      <CardContent>
        <React.Suspense fallback={<LoadingRows />}>
          <UiKitLanguageProvider language={language}>
            <DataTableCellFormatProvider locale={copy.locale}>
              <DataTable
                key={language}
                data={ORDERS}
                columns={table.columns}
                getRowId={getOrderId}
                aria-label={copy.table}
                labels={copy.grid}
                features={table.features}
                sorting={sortingState}
                onSortingChange={setSorting}
                rowSelection={selection}
                onRowSelectionChange={setSelection}
                initialState={INITIAL_STATE}
              />
            </DataTableCellFormatProvider>
          </UiKitLanguageProvider>
        </React.Suspense>
      </CardContent>
    </Card>
  );
}
