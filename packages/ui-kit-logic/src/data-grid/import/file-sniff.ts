// What a file really is, from its first bytes (spec 5.10 and 10: never trust a media type or an extension). An XLSX
// is a ZIP; JSON starts with `{` or `[`; delimited text is valid UTF-8 without NUL bytes. Old binary Excel files,
// PDFs, UTF-16 text and other binaries are named, so the person is told what to do. What the name and media type
// claim is only compared, and a mismatch is a warning: the bytes decide.

import type { TransferWarning } from "../export/table-document";
import type { ImportContentKind } from "./parsed-table";

/** How many leading bytes are sniffed. */
export const SNIFF_BYTES = 4096;

/** What the leading bytes of a file are. */
export type SniffedContent = ImportContentKind | "legacy-xls" | "pdf" | "utf16-text" | "binary" | "empty";

/** A ZIP local-file header: `PK\x03\x04`. Every XLSX starts with one. */
const ZIP_SIGNATURE = [0x50, 0x4b, 0x03, 0x04];
/** The OLE compound-file signature of an old binary `.xls`. */
const OLE_SIGNATURE = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
/** `%PDF-`. */
const PDF_SIGNATURE = [0x25, 0x50, 0x44, 0x46, 0x2d];
/** The UTF-8 byte order mark. */
const UTF8_BOM = [0xef, 0xbb, 0xbf];
/** The UTF-16 byte order marks, little- and big-endian. */
const UTF16_LE_BOM = [0xff, 0xfe];
const UTF16_BE_BOM = [0xfe, 0xff];
/** JSON's whitespace (RFC 8259 §2). */
const JSON_WHITESPACE = /^[\t\n\r ]*/;

/** Whether `bytes` start with `signature`. */
function startsWith(bytes: Uint8Array, signature: readonly number[]): boolean {
  return bytes.length >= signature.length && signature.every((byte: number, index: number): boolean => bytes.at(index) === byte);
}

/** Whether `bytes` are valid UTF-8, allowing a character cut at the end of the sample. */
function isUtf8(bytes: Uint8Array): boolean {
  try {
    new TextDecoder("utf-8", { fatal: true }).decode(bytes, { stream: true });
    return true;
  } catch {
    return false;
  }
}

/**
 * What the leading bytes of a file are.
 *
 * **How to use:** `sniffContent(await source.read(0, SNIFF_BYTES))`.
 * **Design:** pure function over bytes; names and media types are not looked at.
 */
export function sniffContent(leading: Uint8Array): SniffedContent {
  if (leading.length === 0) {
    return "empty";
  }
  if (startsWith(leading, ZIP_SIGNATURE)) {
    return "xlsx";
  }
  if (startsWith(leading, OLE_SIGNATURE)) {
    return "legacy-xls";
  }
  if (startsWith(leading, PDF_SIGNATURE)) {
    return "pdf";
  }
  if (startsWith(leading, UTF16_LE_BOM) || startsWith(leading, UTF16_BE_BOM)) {
    return "utf16-text";
  }
  const body = startsWith(leading, UTF8_BOM) ? leading.subarray(UTF8_BOM.length) : leading;
  if (body.includes(0) || !isUtf8(body)) {
    return "binary";
  }
  const text = new TextDecoder("utf-8").decode(body);
  const first = text.replace(JSON_WHITESPACE, "").at(0);
  return first === "{" || first === "[" ? "json" : "text";
}

/** The kinds a file name's extension claims. */
const EXTENSION_KINDS = new Map<string, ImportContentKind>([
  ["xlsx", "xlsx"],
  ["xlsm", "xlsx"],
  ["json", "json"],
  ["csv", "text"],
  ["tsv", "text"],
  ["txt", "text"],
]);

/** The kinds a media type claims. */
const MEDIA_TYPE_KINDS = new Map<string, ImportContentKind>([
  ["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "xlsx"],
  ["application/json", "json"],
  ["text/csv", "text"],
  ["text/tab-separated-values", "text"],
  ["text/plain", "text"],
]);

/** What a file's name and media type claim it is, or `null` when they claim nothing the grid imports. */
export function claimedContent(name: string, mediaType: string): ImportContentKind | null {
  const byType = MEDIA_TYPE_KINDS.get(mediaType.split(";", 1).join("").trim().toLowerCase());
  const extension = /\.(?<extension>[^./\\]+)$/.exec(name)?.groups?.["extension"]?.toLowerCase() ?? "";
  return byType ?? EXTENSION_KINDS.get(extension) ?? null;
}

/** A warning when what a file claims to be is not what its bytes are. */
export function claimMismatchWarning(claimed: ImportContentKind | null, actual: ImportContentKind): TransferWarning | null {
  if (claimed === null || claimed === actual) {
    return null;
  }
  return {
    code: "content-type-mismatch",
    message: `The file says it is ${claimed}, but its content is ${actual}; it was read as ${actual}.`,
  };
}
