// The one quoted-field scanner behind CSV and TSV: a character state machine that turns text into records.
// It accepts the text in any number of pieces and keeps a half-read record (an open quote, a field, a pending CR)
// in its state between them, so a record split across two chunks reads the same as one piece. Pure: a scan
// takes a state and returns the next one; records go to a sink, which may ask the scan to stop.
//
// Written from RFC 4180 and Papa Parse's documented behaviour; no Papa Parse code is used.

import type { CsvNewline } from "./csv-options";

/** The characters a scan treats as syntax. */
export interface CsvDialect {
  readonly delimiter: string;
  readonly newline: CsvNewline;
  readonly quote: string;
  readonly escape: string;
  /** The comment prefix; empty when the dialect has no comments. */
  readonly comment: string;
}

/** Where the scan is inside a record. */
type CsvScanMode =
  | "record-start"
  | "comment-prefix"
  | "comment"
  | "field-start"
  | "unquoted"
  | "quoted"
  | "escaped"
  | "closing-quote";

/** A quote problem found while scanning a record, by 0-based column. */
export interface CsvScanQuoteIssue {
  readonly kind: "missing-quote" | "invalid-quote";
  readonly column: number;
}

/** One record the scan finished: its fields and quote problems, or a comment line. */
export type CsvScannedRecord =
  | { readonly kind: "fields"; readonly fields: readonly string[]; readonly quoteIssues: readonly CsvScanQuoteIssue[] }
  | { readonly kind: "comment" };

/** What a sink wants after a record. */
export type CsvScanControl = "continue" | "stop";

/** Receives each finished record. */
export type CsvRecordSink = (record: CsvScannedRecord) => CsvScanControl;

/**
 * The scan's state between pieces of text. `field` is the field read so far, unescaped; `raw` is the same field as
 * written, kept while it is quoted so that a malformed quote can be recovered as the literal text.
 */
export interface CsvScanState {
  readonly mode: CsvScanMode;
  readonly fields: readonly string[];
  readonly field: string;
  readonly raw: string;
  readonly pendingCr: boolean;
  readonly skipLf: boolean;
  readonly commentMatched: string;
  readonly quoteIssues: readonly CsvScanQuoteIssue[];
}

/** The state before any text. */
export const CSV_SCAN_START: CsvScanState = {
  mode: "record-start",
  fields: [],
  field: "",
  raw: "",
  pendingCr: false,
  skipLf: false,
  commentMatched: "",
  quoteIssues: [],
};

/** What a scan of one piece of text did: the next state, and whether the sink stopped it. */
export interface CsvScanOutcome {
  readonly state: CsvScanState;
  readonly stopped: boolean;
}

/** The working copy one scan mutates; it never leaves this module. */
interface CsvScanMachine {
  mode: CsvScanMode;
  fields: string[];
  field: string;
  raw: string;
  pendingCr: boolean;
  skipLf: boolean;
  commentMatched: string;
  quoteIssues: CsvScanQuoteIssue[];
  readonly dialect: CsvDialect;
  readonly sink: CsvRecordSink;
}

/** What a character does as a line ending in the current dialect. */
type CsvNewlineAction = "end" | "end-then-skip-lf" | "pending-cr" | "none";

/** A working copy of a state. */
function machineOf(state: CsvScanState, dialect: CsvDialect, sink: CsvRecordSink): CsvScanMachine {
  return { ...state, fields: [...state.fields], quoteIssues: [...state.quoteIssues], dialect, sink };
}

/** The state a working copy has reached. */
function snapshotOf(machine: CsvScanMachine): CsvScanState {
  return {
    mode: machine.mode,
    fields: [...machine.fields],
    field: machine.field,
    raw: machine.raw,
    pendingCr: machine.pendingCr,
    skipLf: machine.skipLf,
    commentMatched: machine.commentMatched,
    quoteIssues: [...machine.quoteIssues],
  };
}

/** How a character outside quotes ends a record, if it does. */
function newlineAction(newline: CsvNewline, char: string): CsvNewlineAction {
  if (char === "\n") return newline === "\n" || newline === "any" ? "end" : "none";
  if (char !== "\r") return "none";
  if (newline === "\r") return "end";
  if (newline === "any") return "end-then-skip-lf";
  return newline === "\r\n" ? "pending-cr" : "none";
}

/** Ends the current field. */
function pushField(machine: CsvScanMachine): void {
  machine.fields.push(machine.field);
  machine.field = "";
  machine.raw = "";
}

/** Hands the finished record to the sink and starts the next one. */
function emitRecord(machine: CsvScanMachine): CsvScanControl {
  const record: CsvScannedRecord = { kind: "fields", fields: machine.fields, quoteIssues: machine.quoteIssues };
  machine.fields = [];
  machine.quoteIssues = [];
  machine.mode = "record-start";
  return machine.sink(record);
}

/** Ends the record at a line ending, from whatever mode the line ending arrived in. */
function endLine(machine: CsvScanMachine): CsvScanControl {
  if (machine.mode === "comment") {
    machine.mode = "record-start";
    return machine.sink({ kind: "comment" });
  }
  pushField(machine);
  return emitRecord(machine);
}

/** Applies a line ending's action; `none` means the character is not a line ending. */
function applyNewline(machine: CsvScanMachine, action: CsvNewlineAction): CsvScanControl {
  if (action === "pending-cr") {
    machine.pendingCr = true;
    return "continue";
  }
  machine.skipLf = action === "end-then-skip-lf";
  return endLine(machine);
}

/** A character with no syntax meaning in the current mode, outside quotes. */
function ordinary(machine: CsvScanMachine, char: string): void {
  if (machine.mode === "comment") return;
  if (machine.mode === "closing-quote") {
    // A closing quote followed by text: the field was never quoted. Keep it exactly as written.
    machine.quoteIssues.push({ kind: "invalid-quote", column: machine.fields.length });
    machine.field = `${machine.raw}${char}`;
    machine.raw = "";
    machine.mode = "unquoted";
    return;
  }
  machine.mode = "unquoted";
  machine.field += char;
}

/**
 * Replays a comment prefix that turned out not to be one, as ordinary field text. A prefix holds no line break, so
 * replaying it never ends a record.
 */
function replayCommentPrefix(machine: CsvScanMachine): void {
  const replay = machine.commentMatched;
  machine.commentMatched = "";
  machine.mode = "field-start";
  for (const char of replay) {
    step(machine, char);
  }
}

/** One character inside a quoted field. */
function stepQuoted(machine: CsvScanMachine, char: string): void {
  const { quote, escape } = machine.dialect;
  machine.raw += char;
  if (machine.mode === "escaped") {
    // Only the quote and the escape itself are escaped; any other pair is kept as written (`C:\path`).
    machine.field += char === quote || char === escape ? char : `${escape}${char}`;
    machine.mode = "quoted";
    return;
  }
  if (char === escape && escape !== quote) {
    machine.mode = "escaped";
    return;
  }
  if (char === quote) {
    machine.mode = "closing-quote";
    return;
  }
  machine.field += char;
}

/** One character at the start of a record, where a comment may begin. */
function stepRecordStart(machine: CsvScanMachine, char: string): CsvScanControl {
  const comment = machine.dialect.comment;
  if (comment !== "" && char === comment.charAt(0)) {
    machine.mode = comment.length === 1 ? "comment" : "comment-prefix";
    machine.commentMatched = comment.length === 1 ? "" : char;
    return "continue";
  }
  machine.mode = "field-start";
  return step(machine, char);
}

/** One character while a comment prefix is being matched. */
function stepCommentPrefix(machine: CsvScanMachine, char: string, comment: string): CsvScanControl {
  if (char === comment.charAt(machine.commentMatched.length)) {
    machine.commentMatched += char;
    if (machine.commentMatched === comment) {
      machine.commentMatched = "";
      machine.mode = "comment";
    }
    return "continue";
  }
  replayCommentPrefix(machine);
  return step(machine, char);
}

/** One character, by mode. The pending CR and LF have been dealt with. */
function step(machine: CsvScanMachine, char: string): CsvScanControl {
  const { delimiter, quote, newline, comment } = machine.dialect;
  switch (machine.mode) {
    case "record-start":
      return stepRecordStart(machine, char);
    case "comment-prefix":
      return stepCommentPrefix(machine, char, comment);
    case "quoted":
    case "escaped":
      stepQuoted(machine, char);
      return "continue";
    case "closing-quote":
      if (char === quote && machine.dialect.escape === quote) {
        machine.field += char;
        machine.raw += char;
        machine.mode = "quoted";
        return "continue";
      }
      break;
    case "field-start":
      if (char === quote) {
        machine.mode = "quoted";
        machine.raw = char;
        return "continue";
      }
      break;
    case "comment":
    case "unquoted":
      break;
  }
  if (char === delimiter && machine.mode !== "comment") {
    pushField(machine);
    machine.mode = "field-start";
    return "continue";
  }
  const action = newlineAction(newline, char);
  if (action !== "none") return applyNewline(machine, action);
  ordinary(machine, char);
  return "continue";
}

/** One character, after a pending CR or a skipped LF from the previous character. */
function feed(machine: CsvScanMachine, char: string): CsvScanControl {
  if (machine.skipLf) {
    machine.skipLf = false;
    if (char === "\n") return "continue";
  }
  if (machine.pendingCr) {
    machine.pendingCr = false;
    if (char === "\n") return endLine(machine);
    // The CR was not the start of a CRLF: it is text.
    ordinary(machine, "\r");
  }
  return step(machine, char);
}

/** Scans one piece of text from `state`. Stops early, mid-text, when the sink says so. */
export function scanCsvText(state: CsvScanState, dialect: CsvDialect, text: string, sink: CsvRecordSink): CsvScanOutcome {
  const machine = machineOf(state, dialect, sink);
  for (let index = 0; index < text.length; index++) {
    if (feed(machine, text.charAt(index)) === "stop") return { state: snapshotOf(machine), stopped: true };
  }
  return { state: snapshotOf(machine), stopped: false };
}

/**
 * Ends the input: a pending CR becomes text, an unclosed quote is reported and kept as written, and the last record
 * is handed to the sink. Input that ends at a line ending has no further record (RFC 4180's optional final CRLF).
 */
export function finishCsvScan(state: CsvScanState, dialect: CsvDialect, sink: CsvRecordSink): void {
  const machine = machineOf(state, dialect, sink);
  if (machine.pendingCr) {
    machine.pendingCr = false;
    ordinary(machine, "\r");
  }
  if (machine.mode === "comment-prefix") replayCommentPrefix(machine);
  switch (machine.mode) {
    case "record-start":
      return;
    case "comment":
      sink({ kind: "comment" });
      return;
    case "quoted":
    case "escaped":
      machine.quoteIssues.push({ kind: "missing-quote", column: machine.fields.length });
      machine.field = machine.raw;
      break;
    default:
      break;
  }
  pushField(machine);
  emitRecord(machine);
}
