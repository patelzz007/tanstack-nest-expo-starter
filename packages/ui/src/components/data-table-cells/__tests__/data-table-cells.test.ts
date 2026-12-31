import * as cells from "@repo/ui/components/data-table-cells/data-table-cells";

describe("the data-table-cells entry", () => {
  it("exports every renderer, the registry, the format provider and the URL guards", () => {
    expect(Object.keys(cells).toSorted()).toEqual([
      "ActionCell",
      "AvatarCell",
      "BadgeCell",
      "BarCell",
      "CheckCell",
      "ChipsCell",
      "CurrencyCell",
      "DATA_TABLE_CELL_DENSITIES",
      "DATA_TABLE_CELL_RENDERER_KEYS",
      "DEFAULT_DATA_TABLE_CELL_LABELS",
      "DataTableCell",
      "DataTableCellFormatProvider",
      "DateCell",
      "HeatmapCell",
      "LinkCell",
      "MAX_BAR_SEGMENTS",
      "MAX_BULLET_BANDS",
      "MAX_CELL_CHIPS",
      "MAX_DOT_MATRIX_ROWS",
      "NumberCell",
      "PercentageCell",
      "ProgressCell",
      "RankCell",
      "RatingCell",
      "SparklineCell",
      "StatusCell",
      "StripCell",
      "TextCell",
      "TrendCell",
      "cellRenderer",
      "safeImageSource",
      "safeLinkHref",
      "useDataTableCellFormat",
      "useViewerDisplayRegion",
    ]);
  });
});
