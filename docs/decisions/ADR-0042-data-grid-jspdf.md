# ADR-0042: jsPDF and jspdf-autotable in `ui-kit-logic`, loaded on demand

- **Status:** Accepted (2027-01-01, at the Phase 0 gate); built in Phase 10
- **Decided by:** Owner (answer 41: add jsPDF and jspdf-autotable behind the existing PDF writer in `ui-kit-logic`;
  Phase 0 answer 6: dependencies of `ui-kit-logic`, loaded with dynamic `import()` only when a PDF is made, used by the
  web in Phase 10, native keeps its HTML export; Phase 0 answer 8: their optional dependencies under pnpm's
  `ignoredOptionalDependencies`). Agent: the document model, the font and `.html()` rules; the owner did not choose
  those separately.
- **Related:** [ADR-0034](ADR-0034-data-grid-ports.md), [ADR-0036](ADR-0036-data-grid-platforms.md),
  [ADR-0041](ADR-0041-data-grid-exceljs.md)
- **Source:** [#51](https://github.com/patelzz007/tanstack-nest-expo-starter/issues/51); the
  [dependency decisions](../initiatives/data-grid/DEPENDENCY-DECISIONS.md) §2; the
  [audit](../initiatives/data-grid/DATA-GRID-AUDIT.md), defect D6

## Context

The grid's "pdf" export prints HTML through a hidden iframe (`packages/ui/src/lib/table/export.ts:67-77`), and native
writes `.html` (`packages/ui-native/src/lib/data-table.ts:195-201`). The text writer `buildTextPdf`
(`packages/ui-kit-logic/src/pdf/text-pdf.ts`) handles printable ASCII in Helvetica on A4, with no tables, no wrapping
and no page break when the text overflows.

## Options

| Option                                                     | For                                                  | Against                                                       |
| ---------------------------------------------------------- | ---------------------------------------------------- | ------------------------------------------------------------- |
| Keep the print dialog                                      | No dependency                                        | Not a file; the layout is the browser's                       |
| Grow `buildTextPdf` into a layout engine                   | No dependency                                        | Font embedding and Unicode subsetting are a large project     |
| **jsPDF and jspdf-autotable in `ui-kit-logic`, on demand** | Tables, wrapping, repeated headers, page breaks; MIT | Two dependencies; a Unicode font adds its own size            |
| The same, in `packages/ui`                                 | Web only, so nothing reaches the phone               | Native could never use it; the owner put it in `ui-kit-logic` |

## Decision

**`jspdf` ^4.2.1 and `jspdf-autotable` ^5.0.9 are dependencies of `@repo/ui-kit-logic`**, loaded with a dynamic
`import()` only when a PDF is made, so no web or phone bundle carries them before that.

- The table document model (columns, header rows, groups, totals, page set-up) is ours, in `ui-kit-logic`, made with
  the export work. jsPDF is only the renderer behind a PDF port.
- `buildTextPdf` stays as the fallback for ASCII text with no dependency.
- **`.html()` is never called.** The grid never renders HTML it did not write.
- Unicode text uses an embedded font subset, loaded only when the text needs it.
- The save step (`Blob`, `URL.createObjectURL`, the download) is web-only and stays in `packages/ui`.
- The web uses it in Phase 10. Native keeps its HTML export until someone asks for PDF.

**Their optional dependencies are never installed.** jsPDF lists `html2canvas`, `dompurify`, `canvg` and `core-js` as
optional dependencies, which load only for `.html()` and SVG rendering. They were first listed under pnpm's
`ignoredOptionalDependencies` in `pnpm-workspace.yaml`, as Phase 0 answer 8 asked. pnpm 12 warns that pnpm 13 will not
read that setting, and names its replacement: `overrides` with the `:optional` selector. So each one is now removed by
a removal override in `pnpm-workspace.yaml` (`"jspdf>canvg:optional": "-"`, and the same for the other three). The
outcome the owner asked for is unchanged: the lockfile has none of the four, and they are never installed.

**Already added:** both packages and the `ignoredOptionalDependencies` list are on the branch `task/data-grid-deps`
(whose tip is commit `087a8dea`; these are commit `d153b988`).

### The spec's §7 criteria

| Criterion                  | Answer                                                                                                                  |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Missing capability         | A real PDF of a table: Unicode text, wrapped cells, repeated headers, page breaks                                       |
| Existing dependencies      | Only by growing `buildTextPdf` into a layout engine with font subsetting                                                |
| Maintenance                | Active: several jsPDF 4 releases in 2026 (4.2.1 on 2026-03-17); autotable 5.0.9 on 2026-10-15                           |
| React 19                   | Not relevant                                                                                                            |
| Node and runtimes          | Node and browser builds; jsdom tests can run the real writer; never loaded in a server render                           |
| Browser-only parts         | Only the save step, which stays in `packages/ui`                                                                        |
| TypeScript strictness      | jsPDF ships `types/index.d.ts`; autotable ships `dist/index.d.ts`, with typed hooks                                     |
| Bundle size                | jsPDF about 110–130 KB gzip, autotable about 15 KB gzip (estimates), both lazy; a font subset about 100–300 KB, on need |
| Licence                    | MIT, both; jsPDF's own dependencies are `@babel/runtime`, `fflate` and `fast-png`                                       |
| If it becomes unmaintained | The document model is ours; jsPDF is one renderer behind a port; `buildTextPdf` remains for ASCII                       |

## As built (export track, 2027-01-01)

- `createTablePdfRenderer` in `packages/ui-kit-logic/src/pdf/table-pdf.ts` is the `PdfRenderer` adapter. It loads
  jsPDF and jspdf-autotable through `import()` on the first PDF. When it fails, `buildTextPdf` is the fallback.
- **It is its own entry, `@repo/ui-kit-logic/table-pdf`.** jsPDF's module imports `canvg`, `dompurify` and
  `html2canvas`, which are never installed. With the adapter in the package root, `expo export` failed with 'Unable to
  resolve "html2canvas"', and so did the web build. The phone never reaches the entry (answer 19). `apps/web` and
  `apps/admin` list the three in `build.rolldownOptions.external`, as jsPDF's README advises, for when the web draws
  PDFs in Phase 10.
- The import and export engine around it is [ADR-0051](ADR-0051-data-grid-import-export.md).

## Consequences

- **Good:** a real PDF of what the grid shows, on the web, with no cost until it is made.
- **Good:** the HTML and SVG renderers never enter the lockfile or a bundle.
- **Bad:** a Unicode font is large; it loads only for text that needs it.
- **Bad:** the phone still exports HTML for "pdf".

## Look at this again when

- Someone asks for PDF on the phone.
- A future jsPDF release makes one of the ignored optional dependencies required.
