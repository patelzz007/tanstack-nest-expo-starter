import type { TableExportWriter } from "@repo/ui-kit-logic";
import { describe, expect, it } from "vite-plus/test";

import { DEFAULT_EXPORT_WRITER_LOADERS } from "../export-writers";

/** The format and file extension of a writer. */
function kindOf(writer: TableExportWriter): string {
  return `${writer.format} .${writer.extension} ${writer.mediaType}`;
}

describe("DEFAULT_EXPORT_WRITER_LOADERS", () => {
  it("gives the CSV and JSON writers at once", async () => {
    expect(kindOf(await DEFAULT_EXPORT_WRITER_LOADERS.csv())).toMatch(/^csv \.csv text\/csv/);
    expect(kindOf(await DEFAULT_EXPORT_WRITER_LOADERS.json())).toMatch(/^json \.json application\/json/);
  });

  it("loads the XLSX and PDF writers on demand", async () => {
    expect(kindOf(await DEFAULT_EXPORT_WRITER_LOADERS.xlsx())).toBe(
      "xlsx .xlsx application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
    expect(kindOf(await DEFAULT_EXPORT_WRITER_LOADERS.pdf())).toBe("pdf .pdf application/pdf");
  });
});
