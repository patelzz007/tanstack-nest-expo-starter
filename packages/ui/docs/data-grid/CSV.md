# CSV and TSV

## Purpose

The data grid reads and writes CSV for import and export, and TSV for copy and paste with Excel and Google Sheets.
This engine does both. It is our own code, built from the behaviour Papa Parse documents (answer 39), so we control
its limits, its errors and its security. No Papa Parse code is used, so no Papa Parse licence notice is needed.

## Scope

It covers:

- parsing CSV in one piece or as a stream of string chunks, with pause and abort;
- detecting the delimiter (comma, tab, pipe, semicolon, and the ASCII record and unit separators) and the line ending
  (`\r\n`, `\n`, `\r`);
- RFC 4180 quoting: quoted fields with delimiters, doubled quotes and line breaks, or a separate escape character;
- header rows, with duplicate and unsafe names renamed;
- optional dynamic typing through a per-column transform;
- comment lines, skipping empty lines, the byte order mark, and a preview limit;
- issues per row, with codes and row numbers, for an import's error download;
- byte and row limits;
- a writer with a formula-injection guard;
- clipboard TSV: parsing a paste into a rectangle, and writing a copy.

It does not cover:

- reading a `File` or decoding bytes. The web's Web Worker host, in `packages/ui`, decodes a file's chunks with
  `TextDecoder` and pushes the strings (answer 49). That host comes later.
- column mapping, validation against a column's schema, or dates. The import flow does those after parsing.
- clipboard HTML. A paste reads TSV and plain text only (answer 50).

## Architecture

The engine lives in `packages/ui-kit-logic/src/data-grid/csv/`. It is pure TypeScript with no React, DOM or platform
global, so the web, the phone and Node all run it.

| File               | What it holds                                                                                      |
| ------------------ | -------------------------------------------------------------------------------------------------- |
| `csv-options.ts`   | The parse and write options as value objects: Zod schemas, branded types, and `create…` factories  |
| `csv-issues.ts`    | `CsvIssue`, everything a parse reports, and `CsvStop`, why it stopped                              |
| `csv-scanner.ts`   | The one quoted-field scanner: a character state machine that keeps a half-read record in its state |
| `csv-dialect.ts`   | Line-ending and delimiter detection from a bounded sample                                          |
| `csv-bytes.ts`     | UTF-8 byte counts, for the byte limit                                                              |
| `csv-parser.ts`    | The streaming parser: pure steps over a state, `parseCsv`, and `createCsvParser`                   |
| `csv-typing.ts`    | `inferCsvCell` and `csvDynamicTyping`                                                              |
| `csv-writer.ts`    | `writeCsv` and the formula guard                                                                   |
| `tsv-clipboard.ts` | `parseTsvClipboard` and `writeTsvClipboard`, the parser and writer set up for the clipboard        |

The parser is a state machine. `pushCsvChunk(state, chunk)` returns the next state and the rows and issues the chunk
finished. Nothing is kept but the record being read, so a file is never held in memory whole. The state is a plain
value: the same state and chunk always give the same step. `createCsvParser` wraps the steps in a closure for hosts
that would rather call `push` and `end`.

Errors are values. A parse never throws on malformed input. It reports an issue and recovers. Options that are not
valid come back from `createCsvParseOptions` as a `CsvOptionsError` value, and a parse only accepts options built
that way.

## How to use it

Parse a whole text:

```ts
import { createCsvParseOptions, csvDynamicTyping, parseCsv } from "@repo/ui-kit-logic";

const options = createCsvParseOptions({ header: true, skipEmpty: "whitespace", transform: csvDynamicTyping() });
if (!options.success) throw options.error; // a programming mistake: the options are code

const result = parseCsv(text, options.options);
result.rows; // each row: row, record, fields (raw), values (typed), byName (a Map)
result.issues; // missing-quote, invalid-quote, too-few-fields, too-many-fields, renamed-header, …
result.stop; // { kind: "complete" } | "preview" | "row-limit" | "byte-limit" | "aborted"
```

Stream a file, chunk by chunk:

```ts
const parser = createCsvParser(options.options, abortController.signal);
for await (const chunk of decodedChunks) {
  showRows(parser.push(chunk));
  reportProgress(parser.progress().byteCount);
}
const { rows, issues, stop } = parser.end();
```

`pause()` stops scanning: chunks pushed while paused wait in a buffer until `resume()`. Pause the source too, or the
buffer grows (up to the byte limit). `abort()`, or an aborted signal, ignores later chunks, and `end()` reports
`aborted`.

Write a file:

```ts
import { createCsvWriteOptions, writeCsv } from "@repo/ui-kit-logic";

const options = createCsvWriteOptions({ byteOrderMark: true }); // Excel reads the BOM as "this is UTF-8"
const text = options.success ? writeCsv({ header: ["Name", "Balance"], rows: [["Ada", -5]] }, options.options) : "";
```

Paste and copy:

```ts
import { parseTsvClipboard, writeTsvClipboard } from "@repo/ui-kit-logic";

const grid = parseTsvClipboard(await clipboard.readText()); // { cells, rowCount, columnCount, issues, stop }
await clipboard.writeText(writeTsvClipboard(selectedCells));
```

### Options

| Option                | Default               | What it does                                                                   |
| --------------------- | --------------------- | ------------------------------------------------------------------------------ |
| `delimiter`           | `"auto"`              | One character, or detect one of `delimiterCandidates`                          |
| `delimiterCandidates` | `, \t \| ; \x1E \x1F` | What `auto` tries, in order                                                    |
| `newline`             | `"auto"`              | `"\n"`, `"\r\n"`, `"\r"`, `"any"` (all three), or detect the first one         |
| `quote`, `escape`     | `"`, the quote        | The quote, and what escapes it inside a quoted field                           |
| `header`              | `false`               | The first kept record names the columns                                        |
| `mapHeader`           | none                  | Renames a header cell before duplicates are made unique                        |
| `comment`             | none                  | Records that start with this prefix are skipped                                |
| `skipEmpty`           | `"none"`              | `"empty"` drops blank lines; `"whitespace"` drops records of blank fields      |
| `transform`           | none                  | `(field, column) => cell`, per field; `csvDynamicTyping()` is the built-in one |
| `preview`             | none                  | Stop after this many data rows                                                 |
| `detectionRows`       | `10`                  | How many records detection reads                                               |
| `maxBytes`            | `104857600` (100 MB)  | The byte limit (answer 49)                                                     |
| `maxRows`             | `500000`              | The row limit (answer 49)                                                      |

### Detection

Detection reads at most the first 64 Ki characters, and only the first `detectionRows` records of them. Until the
sample holds that many, it waits for more chunks, so the answer is the same however the input is split.

- **Line ending:** the first `\r\n`, `\n` or `\r` outside quotes. With none, `\n`.
- **Delimiter:** for each candidate, the field count of each sampled record, blank lines and comments left out. A
  candidate needs two or more fields per record on average. The winner changes its field count least from record to
  record, then has the most fields; an earlier candidate wins a tie. With no winner, the first candidate is used and an
  `undetectable-delimiter` issue says so.

### Dynamic typing

`csvDynamicTyping({ decimalSeparator, columns })` makes a transform. Empty fields become `null`, `true` and `false` (in
any case) become booleans, and plain decimal numbers become numbers. Some numbers stay as text so that no information
is lost: integers with a leading zero (`007`), integers past 2^53, and numbers too large for a double. It never uses
`eval`.

### Rows and issues

`row` is a data row's 1-based number. `record` counts every record of the file, including the header, blank lines and
comments, as a spreadsheet numbers its rows. Issues carry both, so an error download can point at either.

## How not to use it

- Don't pass a file's whole text when you have a stream: push chunks so that memory stays bounded.
- Don't turn rows into plain objects with `{}` and a loop over the header. Use `byName`, a `Map`, or
  `Object.fromEntries(row.byName)`. Header names come from the file.
- Don't build options as object literals. Use `createCsvParseOptions` and `createCsvWriteOptions`; the types refuse
  anything else.
- Don't treat `values` as validated. Typing is a convenience for previews. Validate each value against the target
  column's schema.
- Don't parse clipboard HTML, and don't add an HTML path beside `parseTsvClipboard` (answer 50).
- Don't turn the formula guard off for a file a user downloads.

## Limits

A parse stops when it passes a limit, keeps the rows it has, and says why:

- **Bytes:** UTF-8 bytes, the byte order mark included. The chunk that passes `maxBytes` is cut at the limit, never
  in the middle of a character, and the record it was reading is dropped. The issue and stop are `byte-limit`.
- **Rows:** `maxRows` data rows are read. If there is another, the parse stops with `row-limit`.
- **Paste:** `parseTsvClipboard` also has `maxCells` (a million by default), because padding a ragged paste
  multiplies its rows by its widest row. Past it, the paste keeps the rows that fit and stops with `cell-limit`.

Both limits are configurable. Nothing in the engine reads unbounded data.

## Security

- **Formula injection** (OWASP, "CSV Injection"). The writer puts an apostrophe before a **text** cell whose first
  character is `=`, `+`, `-`, `@`, a tab (U+0009) or a carriage return (U+000D), or the full-width `＝ ＋ － ＠`, so a spreadsheet shows it as text. The
  rule is the grid's one guard, `guardFormulaText` (`data-grid/security/formula-guard.ts`), which the XLSX export uses
  too.
  - A text cell that is a plain decimal number is left alone. It must match
    `^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$`, as `-5`, `+3`, `-1.5e3` and `.5` do. A spreadsheet reads it as
    that number, with nothing to run. This fixes the audit's bug, where `-5` was written as `'-5`.
  - Typed numbers, booleans and empty cells are never touched. A non-finite number is written as text and guarded
    (`-Infinity` becomes `'-Infinity`).
  - The header row is guarded too.
  - The clipboard writer leaves the guard off by default, so a copied formula pastes as a formula. Turn it on with
    `writeTsvClipboard(grid, "escape")` when the cells are untrusted text going to another application. The
    Spreadsheet's copy does the same per cell: `SpreadsheetWorkbook.clipboardText` keeps a formula's text and guards
    every other cell, and a paste of that copy back into the sheet reads the unguarded cells.
- **Prototype pollution.** Rows are `Map`s. Header names `__proto__`, `constructor` and `prototype` are renamed
  (`__proto___1`) and reported, in case a consumer builds objects from rows.
- **No code runs.** Typing is pattern matching. There is no `eval` and no `Function`.
- **Bounded work.** Detection reads a fixed sample. Every limit stops the parse.
- **Trust.** The engine reads text, so it cannot check a file's type. The import host must check the file itself
  and never trust its extension or MIME type (spec §10).

## Dependencies

None beyond Zod. Papa Parse is not a dependency (answer 39).

## Differences from Papa Parse

| Papa Parse                                                       | Ours                                                                         |
| ---------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| A final line ending gives one more, empty row                    | A final line ending ends the last record (RFC 4180), so no extra row         |
| Field counts are checked only with a header                      | Without a header, rows are checked against the first row                     |
| Malformed quotes are reported (`Quotes/InvalidQuotes`)           | They are reported, and the field is kept exactly as written, quotes included |
| A separate escape character escapes the quote only               | It escapes the quote and itself; any other pair is kept as written           |
| `dynamicTyping` turns `007` into `7`                             | Leading-zero integers, and integers past 2^53, stay text                     |
| Multi-character delimiters                                       | One character                                                                |
| Rows as arrays or objects                                        | Rows carry `fields`, `values` and `byName` (a `Map`)                         |
| `newline` has no "any"                                           | `"any"` reads `\r\n`, `\n` and `\r` in one file (the clipboard uses it)      |
| `download`, `worker`, `encoding`, `fastMode`, `beforeFirstChunk` | Not ported. The host does I/O and decoding; every field is scanned           |

## Examples

Excel's clipboard for a 3 × 2 range parses to three rows:

```ts
parseTsvClipboard('Name\tNotes\r\nAda\t"Line 1\nLine 2"\r\nBob\t"Say ""hi"""\r\n').cells;
// [["Name", "Notes"], ["Ada", "Line 1\nLine 2"], ["Bob", 'Say "hi"']]
```

A ragged paste is padded:

```ts
parseTsvClipboard("a\nb\tc\td").cells; // [["a", "", ""], ["b", "c", "d"]]
```

## Testing requirements

The tests live in `packages/ui-kit-logic/src/data-grid/csv/__tests__/` and keep every file at 100% on all four
coverage measures. They include:

- an example test for each behaviour above, with samples of what Excel and Google Sheets put on the clipboard;
- fast-check properties:
  - `parse(write(rows))` gives back `rows` for any grid of strings, any delimiter, any line ending and either quoting;
  - a parse gives the same result however the input is chunked;
  - the guard never changes a plain number;
  - no header reaches a prototype;
  - no input makes the parser throw.

## Known limitations

- A record with no fields cannot be written: it reads back as one empty field.
- Typing knows one decimal separator per transform and no thousands separators. Dates are left to the import flow,
  which turns them into epoch milliseconds.
- `byteCount` counts UTF-8 bytes of the decoded text. A file in another encoding must be decoded by the host first.
- The engine is not yet wired into the grid's export or the showcase's CSV import. The integration does that.

## Red flags and anti-patterns

| Red flag                                          | Why it is wrong                               | Do this instead                                  |
| ------------------------------------------------- | --------------------------------------------- | ------------------------------------------------ |
| `text.split("\n").map((line) => line.split(","))` | Breaks on quoted commas and line breaks       | `parseCsv`                                       |
| A second CSV or TSV tokenizer                     | Two scanners drift apart                      | Configure this one                               |
| `const row = {}; row[header] = value`             | A header can reach the prototype              | `row.byName`                                     |
| Prefixing every cell that starts with `-`         | Corrupts negative numbers (the audit's bug)   | `guardFormulaText`, which leaves plain numbers   |
| Writing `'` before typed numbers                  | They stop being numbers in the spreadsheet    | Pass numbers as numbers; only text is guarded    |
| `Number(field)` for typing                        | `Number("")` is 0, and `Number("0x10")` is 16 | `inferCsvCell`, then the column's schema         |
| Reading a whole upload into one string            | Unbounded memory                              | Stream chunks into `createCsvParser`             |
| Ignoring `stop`                                   | A truncated file looks complete               | Show the user when `stop.kind` is not `complete` |
| Parsing `text/html` from the clipboard            | Untrusted HTML (answer 50)                    | `parseTsvClipboard` on `text/plain`              |
