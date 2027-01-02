// The file writer of the showcase's exports: CSV, an Excel workbook or a PDF, as the request asks. Each format is its
// own adapter; this one picks it and names the file.
import { GRID_EXPORT_MEDIA_TYPES, type GridExportFormat } from "@repo/contracts";

import type {
  DatasetExportFile,
  DatasetExportSheet,
  DatasetFileContent,
  DatasetFileOptions,
  DatasetFileWriter,
} from "../../application/ports/showcase-datasets.js";
import { csvFile } from "./csv-file.js";
import { exportFileName } from "./export-file-name.js";
import { pdfFile } from "./pdf-file.js";
import { xlsxFile } from "./xlsx-file.js";

/** The content of a sheet in a format. */
async function contentOf(
  format: GridExportFormat,
  sheet: DatasetExportSheet,
  options: DatasetFileOptions,
): Promise<DatasetFileContent> {
  switch (format) {
    case "csv": {
      return csvFile(sheet);
    }
    case "xlsx": {
      return xlsxFile(sheet, options.title, options.timeZone);
    }
    case "pdf": {
      return pdfFile(sheet, options.title);
    }
  }
}

/** Writes an export in the format asked for, named after its title. */
export class FormatFileWriter implements DatasetFileWriter {
  /** The file of `sheet` in `options.format`. */
  public async write(sheet: DatasetExportSheet, options: DatasetFileOptions): Promise<DatasetExportFile> {
    return {
      mediaType: GRID_EXPORT_MEDIA_TYPES[options.format],
      fileName: exportFileName(options.title, options.format),
      content: await contentOf(options.format, sheet, options),
    };
  }
}
