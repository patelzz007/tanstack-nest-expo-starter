import { describe, expect, it } from "vite-plus/test";

import { claimedContent, claimMismatchWarning, sniffContent } from "../file-sniff";

/** Bytes from numbers. */
function bytes(...values: readonly number[]): Uint8Array {
  return Uint8Array.from(values);
}

/** UTF-8 bytes of a text. */
function utf8(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}

describe("sniffContent", () => {
  it("names spreadsheets, old workbooks, PDFs and UTF-16 by their signatures", () => {
    expect(sniffContent(bytes(0x50, 0x4b, 0x03, 0x04, 0x14))).toBe("xlsx");
    expect(sniffContent(bytes(0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0))).toBe("legacy-xls");
    expect(sniffContent(utf8("%PDF-1.7"))).toBe("pdf");
    expect(sniffContent(bytes(0xff, 0xfe, 0x61, 0))).toBe("utf16-text");
    expect(sniffContent(bytes(0xfe, 0xff, 0, 0x61))).toBe("utf16-text");
    expect(sniffContent(bytes())).toBe("empty");
  });

  it("tells JSON from delimited text by the first character after whitespace and a BOM", () => {
    expect(sniffContent(utf8(' \n\t[{"a":1}]'))).toBe("json");
    expect(sniffContent(utf8("\uFEFF{}"))).toBe("json");
    expect(sniffContent(utf8("name,age\nAda,36"))).toBe("text");
    expect(sniffContent(utf8("   "))).toBe("text");
  });

  it("calls NUL bytes and invalid UTF-8 binary, but allows a character cut at the end", () => {
    expect(sniffContent(bytes(0x61, 0, 0x62))).toBe("binary");
    expect(sniffContent(bytes(0x61, 0xc3, 0x28))).toBe("binary");
    expect(sniffContent(utf8("café").subarray(0, 4))).toBe("text");
    expect(sniffContent(bytes(0x50, 0x4b))).toBe("text");
  });
});

describe("claims", () => {
  it("are read from the media type first, then the extension", () => {
    expect(claimedContent("rows.csv", "application/json; charset=utf-8")).toBe("json");
    expect(claimedContent("Rows.XLSX", "")).toBe("xlsx");
    expect(claimedContent("rows.tsv", "application/octet-stream")).toBe("text");
    expect(claimedContent("rows", "")).toBeNull();
    expect(claimedContent("archive.tar.gz", "")).toBeNull();
  });

  it("warn when they differ from the content, and the content wins", () => {
    expect(claimMismatchWarning("xlsx", "text")).toEqual({
      code: "content-type-mismatch",
      message: "The file says it is xlsx, but its content is text; it was read as text.",
    });
    expect(claimMismatchWarning("json", "json")).toBeNull();
    expect(claimMismatchWarning(null, "json")).toBeNull();
  });
});
