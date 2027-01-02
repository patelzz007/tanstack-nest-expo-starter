// Detecting a file's line ending and delimiter from its first records, as Papa Parse's `newline: ""` and
// `delimiter: ""` do. Detection reads a bounded sample (the first 64 Ki characters) and answers from the first
// records only, so the answer never depends on how the input was split into chunks: until the sample holds enough,
// it answers "not yet".

import type { CsvDelimiterIssue } from "./csv-issues";
import type { CsvNewline, CsvParseOptions } from "./csv-options";
import {
  CSV_SCAN_START,
  finishCsvScan,
  scanCsvText,
  type CsvDialect,
  type CsvScannedRecord,
  type CsvScanControl,
} from "./csv-scanner";

/** The most characters detection reads. */
export const CSV_DETECTION_SAMPLE_CHARS = 65_536;

/** The fewest fields per record, on average, for a candidate to count as the delimiter. */
const CSV_MIN_AVERAGE_FIELDS = 2;

/** A line ending that detection can find. */
export type CsvLineEnding = "\n" | "\r\n" | "\r";

/** The line ending used when the sample has none: a one-record file. */
const CSV_FALLBACK_LINE_ENDING: CsvLineEnding = "\n";

/** A detected dialect, and the issue to report when no delimiter fit. */
export interface CsvDialectDetection {
  readonly dialect: CsvDialect;
  readonly issues: readonly CsvDelimiterIssue[];
}

/** How consistently one candidate splits the sample. */
interface CsvDelimiterScore {
  readonly delimiter: string;
  readonly average: number;
  readonly delta: number;
}

/**
 * The first line ending outside quotes, or `undefined` while more text could change the answer. Quotes toggle on
 * every quote character, so a doubled quote cancels out. With no line ending in a complete sample, `\n`.
 */
export function detectCsvNewline(text: string, quote: string, complete: boolean): CsvLineEnding | undefined {
  const sampleLength = Math.min(text.length, CSV_DETECTION_SAMPLE_CHARS);
  let quoted = false;
  for (let index = 0; index < sampleLength; index++) {
    const char = text.charAt(index);
    if (char === quote) quoted = !quoted;
    else if (!quoted && char === "\n") return "\n";
    else if (!quoted && char === "\r") {
      // A CR at the end of the text may be the first half of a CRLF.
      if (index + 1 < text.length) return text.charAt(index + 1) === "\n" ? "\r\n" : "\r";
      return complete ? "\r" : undefined;
    }
  }
  return complete || text.length >= CSV_DETECTION_SAMPLE_CHARS ? CSV_FALLBACK_LINE_ENDING : undefined;
}

/** Whether a record is one empty field: a blank line. */
export function isBlankCsvRecord(fields: readonly string[]): boolean {
  return fields.length === 1 && fields.join("") === "";
}

/**
 * The field counts of the sample's first `rows` records, blank lines and comments left out, or `undefined` while
 * the sample is incomplete and holds fewer records.
 */
function sampleFieldCounts(sample: string, dialect: CsvDialect, rows: number, complete: boolean): readonly number[] | undefined {
  const counts: number[] = [];
  const sink = (record: CsvScannedRecord): CsvScanControl => {
    if (record.kind === "fields" && !isBlankCsvRecord(record.fields)) counts.push(record.fields.length);
    return counts.length >= rows ? "stop" : "continue";
  };
  const outcome = scanCsvText(CSV_SCAN_START, dialect, sample, sink);
  if (outcome.stopped) return counts;
  if (!complete) return undefined;
  finishCsvScan(outcome.state, dialect, sink);
  return counts;
}

/** How consistently a candidate splits the sample: the mean field count, and the sum of changes between records. */
function scoreOf(delimiter: string, counts: readonly number[]): CsvDelimiterScore {
  let total = 0;
  let delta = 0;
  let previous: number | undefined;
  for (const count of counts) {
    total += count;
    delta += previous === undefined ? 0 : Math.abs(count - previous);
    previous = count;
  }
  return { delimiter, average: counts.length === 0 ? 0 : total / counts.length, delta };
}

/** Whether `score` beats `best`: fewer changes in field count, then more fields. An earlier candidate wins a tie. */
function beats(score: CsvDelimiterScore, best: CsvDelimiterScore | undefined): boolean {
  if (score.average < CSV_MIN_AVERAGE_FIELDS) return false;
  if (best === undefined || score.delta < best.delta) return true;
  return score.delta === best.delta && score.average > best.average;
}

/**
 * The delimiter that splits the first records most consistently into two or more fields, delimiters inside quotes
 * ignored; `undefined` while the sample is incomplete. When none qualifies, the first candidate and an issue.
 */
export function detectCsvDelimiter(
  text: string,
  base: Omit<CsvDialect, "delimiter">,
  candidates: readonly [string, ...string[]],
  rows: number,
  complete: boolean,
): { readonly delimiter: string; readonly issues: readonly CsvDelimiterIssue[] } | undefined {
  const sample = text.slice(0, CSV_DETECTION_SAMPLE_CHARS);
  const sampleComplete = complete || text.length >= CSV_DETECTION_SAMPLE_CHARS;
  let best: CsvDelimiterScore | undefined;
  for (const delimiter of candidates) {
    const counts = sampleFieldCounts(sample, { ...base, delimiter }, rows, sampleComplete);
    if (counts === undefined) return undefined;
    const score = scoreOf(delimiter, counts);
    if (beats(score, best)) best = score;
  }
  if (best !== undefined) return { delimiter: best.delimiter, issues: [] };
  const [fallback] = candidates;
  return { delimiter: fallback, issues: [{ kind: "undetectable-delimiter", fallback }] };
}

/** The line ending a parse uses: the configured one, or the detected one. */
function newlineFor(text: string, options: CsvParseOptions, complete: boolean): CsvNewline | undefined {
  return options.newline === "auto" ? detectCsvNewline(text, options.quote, complete) : options.newline;
}

/** Detects what the options leave to `auto`, from a complete text: always answers. */
export function detectCsvDialect(text: string, options: CsvParseOptions, complete: true): CsvDialectDetection;
/** Detects what the options leave to `auto`, or `undefined` while the text so far could change the answer. */
export function detectCsvDialect(text: string, options: CsvParseOptions, complete: boolean): CsvDialectDetection | undefined;
/** Detects the line ending, then the delimiter, for whichever the options leave to `auto`. */
export function detectCsvDialect(text: string, options: CsvParseOptions, complete: boolean): CsvDialectDetection | undefined {
  const newline = newlineFor(text, options, complete);
  if (newline === undefined) return undefined;
  const base = { newline, quote: options.quote, escape: options.escape, comment: options.comment ?? "" };
  if (options.delimiter !== "auto") return { dialect: { ...base, delimiter: options.delimiter }, issues: [] };
  const detected = detectCsvDelimiter(text, base, options.delimiterCandidates, options.detectionRows, complete);
  return detected === undefined ? undefined : { dialect: { ...base, delimiter: detected.delimiter }, issues: detected.issues };
}
