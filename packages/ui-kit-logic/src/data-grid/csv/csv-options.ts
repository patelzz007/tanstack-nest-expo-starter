// The CSV engine's options, as value objects: parsed once with Zod, so a parser or writer never runs with a
// delimiter that is also the quote, a newline as a delimiter, or a limit of zero. Building one never throws;
// an invalid input comes back as a typed error value.

import { z } from "zod";

/** A field after parsing: the raw text, or what a column's transform made of it. */
export const CsvCellSchema = z.union([z.string(), z.number(), z.boolean(), z.null()]);

/** A field after parsing: the raw text, or what a column's transform made of it. */
export type CsvCell = z.output<typeof CsvCellSchema>;

/** Where a field sits: its 0-based position and, when the file has a header row, its column's name. */
export interface CsvColumn {
  readonly index: number;
  readonly name: string | undefined;
}

/** Converts one raw field, for example to a number. Pure: it must not read or write anything else. */
export type CsvFieldTransform = (field: string, column: CsvColumn) => CsvCell;

/** Renames one header cell before duplicate names are made unique. */
export type CsvHeaderMapper = (name: string, index: number) => string;

/** The record separator a parse uses: one of the three line endings, or `any` of them (mixed files, the clipboard). */
export const CsvNewlineSchema = z.enum(["\n", "\r\n", "\r", "any"]);

/** The record separator a parse uses. */
export type CsvNewline = z.output<typeof CsvNewlineSchema>;

/** The line ending a writer puts between records. */
export const CsvWriteNewlineSchema = z.enum(["\n", "\r\n", "\r"]);

/** The line ending a writer puts between records. */
export type CsvWriteNewline = z.output<typeof CsvWriteNewlineSchema>;

/** Which empty records a parse drops: none, records of one empty field (a blank line), or records of blank fields. */
export const CsvSkipEmptySchema = z.enum(["none", "empty", "whitespace"]);

/** Which empty records a parse drops. `whitespace` is Papa Parse's `greedy`. */
export type CsvSkipEmpty = z.output<typeof CsvSkipEmptySchema>;

/** Whether a writer guards text cells against spreadsheet formula injection (OWASP). */
export const CsvFormulaGuardSchema = z.enum(["escape", "off"]);

/** Whether a writer guards text cells against spreadsheet formula injection. */
export type CsvFormulaGuard = z.output<typeof CsvFormulaGuardSchema>;

/** Unicode's byte order mark. A parse strips it from the start of the input; a writer can add it for Excel. */
export const CSV_BYTE_ORDER_MARK = "\uFEFF";

/** ASCII's record separator, a delimiter some exports use. */
export const CSV_RECORD_SEPARATOR = "\u001E";

/** ASCII's unit separator, a delimiter some exports use. */
export const CSV_UNIT_SEPARATOR = "\u001F";

/** The delimiters `delimiter: "auto"` tries, in order: an earlier one wins a tie. */
export const CSV_DELIMITER_CANDIDATES: readonly [string, ...string[]] = [
  ",",
  "\t",
  "|",
  ";",
  CSV_RECORD_SEPARATOR,
  CSV_UNIT_SEPARATOR,
];

/** Bytes per mebibyte. */
const BYTES_PER_MEBIBYTE = 1024 * 1024;

/** The default byte limit of one parse: 100 MB (answer 49). */
export const CSV_DEFAULT_MAX_BYTES = 100 * BYTES_PER_MEBIBYTE;

/** The default row limit of one parse: 500,000 data rows (answer 49). */
export const CSV_DEFAULT_MAX_ROWS = 500_000;

/** How many records delimiter detection reads, by default. */
export const CSV_DEFAULT_DETECTION_ROWS = 10;

/** The most records delimiter detection may be asked to read. */
const CSV_MAX_DETECTION_ROWS = 1000;

/** The most delimiters `auto` may be asked to try. */
const CSV_MAX_DELIMITER_CANDIDATES = 16;

/** The longest comment prefix. */
const CSV_MAX_COMMENT_LENGTH = 16;

/** One UTF-16 unit that may separate fields: not a line break, and not the byte order mark. */
const CsvDelimiterSchema = z
  .string()
  .length(1)
  .refine((value: string): boolean => value !== "\r" && value !== "\n" && value !== CSV_BYTE_ORDER_MARK, {
    message: "A delimiter cannot be a line break or the byte order mark.",
  });

/** One UTF-16 unit that may quote or escape: not a line break. */
const CsvQuoteSchema = z
  .string()
  .length(1)
  .refine((value: string): boolean => value !== "\r" && value !== "\n", { message: "A quote cannot be a line break." });

/** A function value: the transform and header hooks are code, not data. */
const FunctionSchema = z.instanceof(Function);

/** The parts of the parse options that are data, before cross-field checks. */
const CsvParseOptionsShape = z.object({
  /** One delimiter, or `auto` to detect one of `delimiterCandidates` from the first records. */
  delimiter: z.union([z.literal("auto"), CsvDelimiterSchema]).default("auto"),
  delimiterCandidates: z
    .tuple([CsvDelimiterSchema], CsvDelimiterSchema)
    .refine((candidates: readonly string[]): boolean => candidates.length <= CSV_MAX_DELIMITER_CANDIDATES, {
      message: "Too many delimiter candidates.",
    })
    .default((): [string, ...string[]] => [...CSV_DELIMITER_CANDIDATES]),
  /** One line ending, `any`, or `auto` to detect the first line ending outside quotes. */
  newline: z.union([z.literal("auto"), CsvNewlineSchema]).default("auto"),
  quote: CsvQuoteSchema.default('"'),
  /** The character that escapes a quote inside a quoted field. Defaults to the quote itself (RFC 4180's `""`). */
  escape: CsvQuoteSchema.optional(),
  /** Whether the first kept record names the columns. */
  header: z.boolean().default(false),
  /** Records whose first characters are this prefix are skipped. */
  comment: z.string().min(1).max(CSV_MAX_COMMENT_LENGTH).optional(),
  skipEmpty: CsvSkipEmptySchema.default("none"),
  /** Stop after this many data rows, for an import preview. */
  preview: z.number().int().positive().optional(),
  detectionRows: z.number().int().positive().max(CSV_MAX_DETECTION_ROWS).default(CSV_DEFAULT_DETECTION_ROWS),
  maxBytes: z.number().int().positive().default(CSV_DEFAULT_MAX_BYTES),
  maxRows: z.number().int().positive().default(CSV_DEFAULT_MAX_ROWS),
  transform: z.custom<CsvFieldTransform>((value): boolean => FunctionSchema.safeParse(value).success).optional(),
  mapHeader: z.custom<CsvHeaderMapper>((value): boolean => FunctionSchema.safeParse(value).success).optional(),
});

/** The delimiters a parse may use: the fixed one, or every candidate. */
function delimitersOf(options: z.output<typeof CsvParseOptionsShape>): readonly string[] {
  return options.delimiter === "auto" ? options.delimiterCandidates : [options.delimiter];
}

/**
 * The parse options. A delimiter can be neither the quote nor the escape, and a comment can neither contain a line
 * break nor start with a delimiter or the quote; otherwise one character would mean two things.
 */
export const CsvParseOptionsSchema = CsvParseOptionsShape.superRefine(
  (options: z.output<typeof CsvParseOptionsShape>, context: z.RefinementCtx): void => {
    const escape = options.escape ?? options.quote;
    for (const delimiter of delimitersOf(options)) {
      if (delimiter === options.quote || delimiter === escape) {
        context.addIssue({ code: "custom", path: ["delimiter"], message: "A delimiter cannot be the quote or the escape." });
      }
    }
    const comment = options.comment;
    if (comment === undefined) return;
    const first = comment.charAt(0);
    if (comment.includes("\r") || comment.includes("\n")) {
      context.addIssue({ code: "custom", path: ["comment"], message: "A comment prefix cannot contain a line break." });
    }
    if (first === options.quote || delimitersOf(options).includes(first)) {
      context.addIssue({
        code: "custom",
        path: ["comment"],
        message: "A comment prefix cannot start with a delimiter or the quote.",
      });
    }
  },
)
  .transform((options: z.output<typeof CsvParseOptionsShape>) => ({ ...options, escape: options.escape ?? options.quote }))
  .brand<"CsvParseOptions">();

/** What a caller passes to build parse options: every field is optional. */
export type CsvParseOptionsInput = z.input<typeof CsvParseOptionsSchema>;

/** Valid parse options. Only {@link createCsvParseOptions} (or the defaults) can make one. */
export type CsvParseOptions = z.output<typeof CsvParseOptionsSchema>;

/** The write options, before cross-field checks. */
const CsvWriteOptionsShape = z.object({
  delimiter: CsvDelimiterSchema.default(","),
  newline: CsvWriteNewlineSchema.default("\r\n"),
  quote: CsvQuoteSchema.default('"'),
  escape: CsvQuoteSchema.optional(),
  /** `as-needed` quotes a field only when it must be; `always` quotes every field. */
  quoting: z.enum(["as-needed", "always"]).default("as-needed"),
  formulaGuard: CsvFormulaGuardSchema.default("escape"),
  /** Start with a byte order mark, which tells Excel the file is UTF-8. */
  byteOrderMark: z.boolean().default(false),
  /** End every record, the last one too, with the line ending. */
  trailingNewline: z.boolean().default(false),
});

/** The write options. The delimiter can be neither the quote nor the escape. */
export const CsvWriteOptionsSchema = CsvWriteOptionsShape.superRefine(
  (options: z.output<typeof CsvWriteOptionsShape>, context: z.RefinementCtx): void => {
    if (options.delimiter === options.quote || options.delimiter === (options.escape ?? options.quote)) {
      context.addIssue({ code: "custom", path: ["delimiter"], message: "A delimiter cannot be the quote or the escape." });
    }
  },
)
  .transform((options: z.output<typeof CsvWriteOptionsShape>) => ({ ...options, escape: options.escape ?? options.quote }))
  .brand<"CsvWriteOptions">();

/** What a caller passes to build write options: every field is optional. */
export type CsvWriteOptionsInput = z.input<typeof CsvWriteOptionsSchema>;

/** Valid write options. Only {@link createCsvWriteOptions} (or the defaults) can make one. */
export type CsvWriteOptions = z.output<typeof CsvWriteOptionsSchema>;

/** Options that were refused. `cause` holds Zod's issues, each with the path of the field at fault. */
export class CsvOptionsError extends Error {
  public constructor(options?: ErrorOptions) {
    super("Invalid CSV options", options);
    this.name = "CsvOptionsError";
  }
}

/** Parse options, or why they were refused. */
export type CsvParseOptionsResult =
  | { readonly success: true; readonly options: CsvParseOptions }
  | { readonly success: false; readonly error: CsvOptionsError };

/** Write options, or why they were refused. */
export type CsvWriteOptionsResult =
  | { readonly success: true; readonly options: CsvWriteOptions }
  | { readonly success: false; readonly error: CsvOptionsError };

/** Builds parse options from a caller's input. Never throws. */
export function createCsvParseOptions(input: CsvParseOptionsInput = {}): CsvParseOptionsResult {
  const parsed = CsvParseOptionsSchema.safeParse(input);
  return parsed.success
    ? { success: true, options: parsed.data }
    : { success: false, error: new CsvOptionsError({ cause: parsed.error }) };
}

/** Builds write options from a caller's input. Never throws. */
export function createCsvWriteOptions(input: CsvWriteOptionsInput = {}): CsvWriteOptionsResult {
  const parsed = CsvWriteOptionsSchema.safeParse(input);
  return parsed.success
    ? { success: true, options: parsed.data }
    : { success: false, error: new CsvOptionsError({ cause: parsed.error }) };
}

/** The defaults: detect the delimiter and line ending, no header, no typing, 100 MB and 500,000 rows. */
export const DEFAULT_CSV_PARSE_OPTIONS: CsvParseOptions = CsvParseOptionsSchema.parse({});

/** The defaults: commas, CRLF, quotes only where needed, the formula guard on, no byte order mark. */
export const DEFAULT_CSV_WRITE_OPTIONS: CsvWriteOptions = CsvWriteOptionsSchema.parse({});
