// The CSV parser: a pure, incremental state machine over string chunks. Each step takes a state and a chunk
// and returns the next state with the rows and issues the chunk completed; nothing is held but the half-read
// record, so a file is never in memory whole. The byte and row limits stop a parse with an issue, never
// silently. Malformed input never throws. A Web Worker host (web only) feeds it a file's decoded chunks.

import { endsWithHighSurrogate, utf8ByteLength, utf8Prefix } from "./csv-bytes";
import { CSV_DETECTION_SAMPLE_CHARS, detectCsvDialect, isBlankCsvRecord } from "./csv-dialect";
import type { CsvIssue, CsvStop } from "./csv-issues";
import {
  CSV_BYTE_ORDER_MARK,
  DEFAULT_CSV_PARSE_OPTIONS,
  type CsvCell,
  type CsvFieldTransform,
  type CsvNewline,
  type CsvParseOptions,
  type CsvSkipEmpty,
} from "./csv-options";
import {
  CSV_SCAN_START,
  finishCsvScan,
  scanCsvText,
  type CsvDialect,
  type CsvRecordSink,
  type CsvScanControl,
  type CsvScannedRecord,
  type CsvScanQuoteIssue,
  type CsvScanState,
} from "./csv-scanner";

/**
 * One data row. `row` is its 1-based number among the data rows; `record` its 1-based number among every record of
 * the file, as a spreadsheet numbers rows. `fields` are the raw texts, `values` what the transform made of them, and
 * `byName` the values by header name: empty without a header row. `byName` is a `Map`, so no header can reach an
 * object's prototype.
 */
export interface CsvRow {
  readonly row: number;
  readonly record: number;
  readonly fields: readonly string[];
  readonly values: readonly CsvCell[];
  readonly byName: ReadonlyMap<string, CsvCell>;
}

/** The delimiter and line ending a parse is using. */
export interface CsvDialectMeta {
  readonly delimiter: string;
  readonly newline: CsvNewline;
}

/** A parse's progress: the dialect (once known), the header, and the counts so far. */
export interface CsvParseMeta {
  readonly dialect: CsvDialectMeta | undefined;
  readonly fields: readonly string[] | undefined;
  readonly rowCount: number;
  readonly recordCount: number;
  readonly byteCount: number;
}

/**
 * The parser between chunks. `buffer` holds text not yet scanned: while the dialect is being detected, or while the
 * parser is paused. A stopped parser (`stop` set) ignores further chunks.
 */
export interface CsvParserState {
  readonly options: CsvParseOptions;
  readonly paused: boolean;
  readonly started: boolean;
  /** A high surrogate that ended the last chunk, waiting for its pair. */
  readonly heldBack: string;
  readonly buffer: string;
  readonly bufferedLineBreaks: number;
  readonly byteLimitReached: boolean;
  readonly dialect: CsvDialect | undefined;
  readonly scan: CsvScanState;
  readonly header: readonly string[] | undefined;
  readonly expectedFields: number | undefined;
  readonly rowCount: number;
  readonly recordCount: number;
  readonly byteCount: number;
  readonly stop: CsvStop | undefined;
}

/** What one step did: the next state, and the rows and issues it completed. */
export interface CsvParseStep {
  readonly state: CsvParserState;
  readonly rows: readonly CsvRow[];
  readonly issues: readonly CsvIssue[];
}

/** The last step: the rows and issues still to come, the final progress, and why the parse stopped. */
export interface CsvParseEnd extends CsvParseStep {
  readonly meta: CsvParseMeta;
  readonly stop: CsvStop;
}

/** A whole parse: every row and issue, the final progress, and why it stopped. */
export interface CsvParseResult {
  readonly rows: readonly CsvRow[];
  readonly issues: readonly CsvIssue[];
  readonly meta: CsvParseMeta;
  readonly stop: CsvStop;
}

/** Header names that are object keys with special meaning: renamed, in case a consumer builds objects from rows. */
const RESERVED_HEADER_NAMES: ReadonlySet<string> = new Set(["__proto__", "constructor", "prototype"]);

/** The `byName` of every row of a file without a header row. */
const NO_NAMES: ReadonlyMap<string, CsvCell> = new Map();

/** The working copy of one step's counters and output. */
interface CsvParseSession {
  readonly options: CsvParseOptions;
  header: readonly string[] | undefined;
  expectedFields: number | undefined;
  rowCount: number;
  recordCount: number;
  stop: CsvStop | undefined;
  readonly rows: CsvRow[];
  readonly issues: CsvIssue[];
}

/** A parser that has read nothing. */
export function createCsvParserState(options: CsvParseOptions = DEFAULT_CSV_PARSE_OPTIONS): CsvParserState {
  const dialect: CsvDialect | undefined =
    options.delimiter !== "auto" && options.newline !== "auto"
      ? {
          delimiter: options.delimiter,
          newline: options.newline,
          quote: options.quote,
          escape: options.escape,
          comment: options.comment ?? "",
        }
      : undefined;
  return {
    options,
    paused: false,
    started: false,
    heldBack: "",
    buffer: "",
    bufferedLineBreaks: 0,
    byteLimitReached: false,
    dialect,
    scan: CSV_SCAN_START,
    header: undefined,
    expectedFields: undefined,
    rowCount: 0,
    recordCount: 0,
    byteCount: 0,
    stop: undefined,
  };
}

/** A step that completed nothing. */
function idle(state: CsvParserState): CsvParseStep {
  return { state, rows: [], issues: [] };
}

/** How many CR and LF characters a chunk holds: an upper bound on the records it ends. */
function countLineBreaks(text: string): number {
  let count = 0;
  for (let index = 0; index < text.length; index++) {
    const char = text.charAt(index);
    if (char === "\r" || char === "\n") count += 1;
  }
  return count;
}

/** Whether a record is dropped by `skipEmpty`. */
function isSkipped(fields: readonly string[], skipEmpty: CsvSkipEmpty): boolean {
  if (skipEmpty === "none") return false;
  if (skipEmpty === "empty") return isBlankCsvRecord(fields);
  return fields.every((field: string): boolean => field.trim() === "");
}

/** Header names, mapped, then made unique and safe; each rename is reported. */
function buildHeader(fields: readonly string[], session: CsvParseSession): readonly string[] {
  const mapHeader = session.options.mapHeader;
  const used = new Set<string>();
  return fields.map((field: string, index: number): string => {
    const name = mapHeader === undefined ? field : mapHeader(field, index);
    let unique = name;
    for (let suffix = 1; RESERVED_HEADER_NAMES.has(unique) || used.has(unique); suffix++) {
      unique = `${name}_${suffix}`;
    }
    if (unique !== name) {
      const reason = RESERVED_HEADER_NAMES.has(name) ? "reserved" : "duplicate";
      session.issues.push({ kind: "renamed-header", column: index, from: name, to: unique, reason });
    }
    used.add(unique);
    return unique;
  });
}

/** Reports a record's quote problems against its row (`null` for the header). */
function reportQuoteIssues(quoteIssues: readonly CsvScanQuoteIssue[], row: number | null, session: CsvParseSession): void {
  for (const issue of quoteIssues) {
    session.issues.push({ kind: issue.kind, row, record: session.recordCount, column: issue.column });
  }
}

/** The values by header name; the fields past the header have no name. */
function namesOf(header: readonly string[] | undefined, values: readonly CsvCell[]): ReadonlyMap<string, CsvCell> {
  if (header === undefined) return NO_NAMES;
  const byName = new Map<string, CsvCell>();
  values.forEach((value: CsvCell, index: number): void => {
    const name = header.at(index);
    if (name !== undefined) byName.set(name, value);
  });
  return byName;
}

/** Builds a data row, checking its field count against the header or the first row. */
function buildRow(fields: readonly string[], session: CsvParseSession): CsvRow {
  const transform: CsvFieldTransform | undefined = session.options.transform;
  const header = session.header;
  const expected = session.expectedFields ?? fields.length;
  session.expectedFields = expected;
  if (fields.length !== expected) {
    const kind = fields.length < expected ? "too-few-fields" : "too-many-fields";
    session.issues.push({ kind, row: session.rowCount, record: session.recordCount, expected, actual: fields.length });
  }
  const values: readonly CsvCell[] =
    transform === undefined
      ? fields
      : fields.map((field: string, index: number): CsvCell => transform(field, { index, name: header?.at(index) }));
  return { row: session.rowCount, record: session.recordCount, fields, values, byName: namesOf(header, values) };
}

/** Takes each scanned record: counts it, skips it, reads it as the header, or adds it as a row. */
function recordSink(session: CsvParseSession): CsvRecordSink {
  return (record: CsvScannedRecord): CsvScanControl => {
    session.recordCount += 1;
    if (record.kind === "comment" || isSkipped(record.fields, session.options.skipEmpty)) return "continue";
    if (session.options.header && session.header === undefined) {
      reportQuoteIssues(record.quoteIssues, null, session);
      session.header = buildHeader(record.fields, session);
      session.expectedFields = session.header.length;
      return "continue";
    }
    const { maxRows, preview } = session.options;
    if (session.rowCount >= maxRows) {
      session.stop = { kind: "row-limit", limit: maxRows };
      session.issues.push({ kind: "row-limit", limit: maxRows });
      return "stop";
    }
    session.rowCount += 1;
    reportQuoteIssues(record.quoteIssues, session.rowCount, session);
    session.rows.push(buildRow(record.fields, session));
    if (preview !== undefined && session.rowCount >= preview) {
      session.stop = { kind: "preview", rows: preview };
      return "stop";
    }
    return "continue";
  };
}

/** A fresh working copy of a state's counters, starting with `issues`. */
function sessionOf(state: CsvParserState, issues: readonly CsvIssue[]): CsvParseSession {
  return {
    options: state.options,
    header: state.header,
    expectedFields: state.expectedFields,
    rowCount: state.rowCount,
    recordCount: state.recordCount,
    stop: undefined,
    rows: [],
    issues: [...issues],
  };
}

/** Scans the buffer; a byte limit reached on the way in stops the parse here, the half-read record dropped. */
function scanBuffer(state: CsvParserState, dialect: CsvDialect, session: CsvParseSession): CsvScanState | undefined {
  const outcome = scanCsvText(state.scan, dialect, state.buffer, recordSink(session));
  if (outcome.stopped) return undefined;
  if (state.byteLimitReached) {
    session.stop = { kind: "byte-limit", limit: state.options.maxBytes };
    session.issues.push({ kind: "byte-limit", limit: state.options.maxBytes });
    return undefined;
  }
  return outcome.state;
}

/** The step a session produced. */
function stepOf(
  state: CsvParserState,
  dialect: CsvDialect,
  session: CsvParseSession,
  scan: CsvScanState | undefined,
): CsvParseStep {
  const next: CsvParserState = {
    ...state,
    buffer: "",
    bufferedLineBreaks: 0,
    dialect,
    scan: scan ?? CSV_SCAN_START,
    header: session.header,
    expectedFields: session.expectedFields,
    rowCount: session.rowCount,
    recordCount: session.recordCount,
    stop: session.stop,
  };
  return { state: next, rows: session.rows, issues: session.issues };
}

/** Whether the buffer may hold enough to detect the dialect: enough line breaks, or a full sample. */
function mayDetect(state: CsvParserState): boolean {
  const needed = state.options.delimiter === "auto" ? state.options.detectionRows : 1;
  return state.byteLimitReached || state.bufferedLineBreaks >= needed || state.buffer.length >= CSV_DETECTION_SAMPLE_CHARS;
}

/** Scans what is buffered, detecting the dialect first if it is still unknown. */
function drain(state: CsvParserState): CsvParseStep {
  if (state.dialect !== undefined) {
    const session = sessionOf(state, []);
    return stepOf(state, state.dialect, session, scanBuffer(state, state.dialect, session));
  }
  if (!mayDetect(state)) return idle(state);
  const detection = detectCsvDialect(state.buffer, state.options, state.byteLimitReached);
  if (detection === undefined) return idle(state);
  const session = sessionOf(state, detection.issues);
  return stepOf(state, detection.dialect, session, scanBuffer(state, detection.dialect, session));
}

/** Takes text into the buffer, cut at the byte limit, then scans unless paused. */
function accept(state: CsvParserState, input: string): CsvParseStep {
  const room = state.options.maxBytes - state.byteCount;
  const bytes = utf8ByteLength(input);
  const over = bytes > room;
  const accepted = over ? utf8Prefix(input, room) : input;
  const started = state.started || accepted !== "";
  const text = !state.started && accepted.startsWith(CSV_BYTE_ORDER_MARK) ? accepted.slice(1) : accepted;
  const next: CsvParserState = {
    ...state,
    started,
    buffer: `${state.buffer}${text}`,
    bufferedLineBreaks: state.bufferedLineBreaks + countLineBreaks(text),
    byteLimitReached: state.byteLimitReached || over,
    byteCount: state.byteCount + (over ? utf8ByteLength(accepted) : bytes),
  };
  return next.paused ? idle(next) : drain(next);
}

/**
 * Feeds one chunk. A leading byte order mark is stripped. A chunk that passes the byte limit is cut at the limit, and
 * the parse stops with a `byte-limit` issue. A high surrogate that ends the chunk waits for the next one, so a pair is
 * never split. While paused, the chunk is only buffered. After a stop, chunks are ignored.
 */
export function pushCsvChunk(state: CsvParserState, chunk: string): CsvParseStep {
  if (state.stop !== undefined) return idle(state);
  const joined = `${state.heldBack}${chunk}`;
  const heldBack = endsWithHighSurrogate(joined) ? joined.slice(-1) : "";
  return accept({ ...state, heldBack }, joined.slice(0, joined.length - heldBack.length));
}

/** Stops scanning; later chunks are buffered until {@link resumeCsvParser}. Pause the source too, or memory grows. */
export function pauseCsvParser(state: CsvParserState): CsvParserState {
  return { ...state, paused: true };
}

/** Scans what was buffered while paused. */
export function resumeCsvParser(state: CsvParserState): CsvParseStep {
  return state.stop === undefined ? drain({ ...state, paused: false }) : idle(state);
}

/** Stops the parse for good: later chunks are ignored, and the end reports `aborted`. */
export function abortCsvParser(state: CsvParserState): CsvParserState {
  return state.stop === undefined ? { ...state, buffer: "", bufferedLineBreaks: 0, stop: { kind: "aborted" } } : state;
}

/** The progress so far. */
export function csvParseMeta(state: CsvParserState): CsvParseMeta {
  const dialect =
    state.dialect === undefined ? undefined : { delimiter: state.dialect.delimiter, newline: state.dialect.newline };
  return {
    dialect,
    fields: state.header,
    rowCount: state.rowCount,
    recordCount: state.recordCount,
    byteCount: state.byteCount,
  };
}

/** Ends the input: detects the dialect if still unknown, scans the buffer, and reads the last record. Never throws. */
export function endCsvParser(state: CsvParserState): CsvParseEnd {
  if (state.stop !== undefined) return { ...idle(state), meta: csvParseMeta(state), stop: state.stop };
  // A held-back high surrogate has no pair coming: it is text. Buffer it without scanning, then scan everything.
  const flushed = accept({ ...state, heldBack: "", paused: true }, state.heldBack).state;
  const detection =
    flushed.dialect === undefined
      ? detectCsvDialect(flushed.buffer, flushed.options, true)
      : { dialect: flushed.dialect, issues: [] };
  const session = sessionOf(flushed, detection.issues);
  const scan = scanBuffer(flushed, detection.dialect, session);
  if (scan !== undefined) finishCsvScan(scan, detection.dialect, recordSink(session));
  const stop: CsvStop = session.stop ?? { kind: "complete" };
  session.stop = stop;
  const step = stepOf({ ...flushed, paused: false }, detection.dialect, session, undefined);
  return { ...step, meta: csvParseMeta(step.state), stop };
}

/** Parses a whole text in one go. Never throws; problems are in `issues`. */
export function parseCsv(text: string, options: CsvParseOptions = DEFAULT_CSV_PARSE_OPTIONS): CsvParseResult {
  const pushed = pushCsvChunk(createCsvParserState(options), text);
  const ended = endCsvParser(pushed.state);
  return {
    rows: [...pushed.rows, ...ended.rows],
    issues: [...pushed.issues, ...ended.issues],
    meta: ended.meta,
    stop: ended.stop,
  };
}

/** Anything with an `aborted` flag, such as an `AbortSignal`. */
export interface CsvAbortSignal {
  readonly aborted: boolean;
}

/** A parser held in a closure, for hosts that push chunks one by one. It collects every issue. */
export interface CsvStreamParser {
  /** Feeds a chunk; returns the rows it completed. */
  readonly push: (chunk: string) => readonly CsvRow[];
  readonly pause: () => void;
  /** Scans what was buffered while paused; returns the rows it completed. */
  readonly resume: () => readonly CsvRow[];
  readonly abort: () => void;
  /** Ends the input; returns the last rows, every issue, the progress and why the parse stopped. */
  readonly end: () => CsvParseResult;
  readonly issues: () => readonly CsvIssue[];
  readonly progress: () => CsvParseMeta;
}

/** A stateful wrapper over the pure steps. With a `signal`, every call first checks whether it was aborted. */
export function createCsvParser(options: CsvParseOptions = DEFAULT_CSV_PARSE_OPTIONS, signal?: CsvAbortSignal): CsvStreamParser {
  let state = createCsvParserState(options);
  const issues: CsvIssue[] = [];
  const checkSignal = (): void => {
    if (signal?.aborted === true) state = abortCsvParser(state);
  };
  const apply = (step: CsvParseStep): readonly CsvRow[] => {
    state = step.state;
    for (const issue of step.issues) issues.push(issue);
    return step.rows;
  };
  return {
    push: (chunk: string): readonly CsvRow[] => {
      checkSignal();
      return apply(pushCsvChunk(state, chunk));
    },
    pause: (): void => {
      state = pauseCsvParser(state);
    },
    resume: (): readonly CsvRow[] => {
      checkSignal();
      return apply(resumeCsvParser(state));
    },
    abort: (): void => {
      state = abortCsvParser(state);
    },
    end: (): CsvParseResult => {
      checkSignal();
      const ended = endCsvParser(state);
      const rows = apply(ended);
      return { rows, issues: [...issues], meta: ended.meta, stop: ended.stop };
    },
    issues: (): readonly CsvIssue[] => [...issues],
    progress: (): CsvParseMeta => csvParseMeta(state),
  };
}
