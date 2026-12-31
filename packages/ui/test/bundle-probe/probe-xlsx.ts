// The XLSX export and import: the adapter, which loads ExcelJS itself with a dynamic import on the first use.

export {
  createExcelJsWorkbookReader,
  createExcelJsWorkbookWriter,
} from "../../src/internal/data-grid/adapters/xlsx/exceljs-workbook";
